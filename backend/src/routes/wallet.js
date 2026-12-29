import { Router } from 'express'
import bcrypt from 'bcryptjs'
import database from '../db/database.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

const MAX_TRANSACTION_AMOUNT = 10000000
const PAYSTACK_API = 'https://api.paystack.co'

function parseAmount(value) {
  const amount = Number(value)
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_TRANSACTION_AMOUNT) return null
  return amount
}

function idempotencyKey(req) {
  const key = req.get('Idempotency-Key') || req.body?.idempotencyKey
  return typeof key === 'string' && key.trim().length >= 8 && key.trim().length <= 128 ? key.trim() : null
}

function findExistingTransaction(userId, key) {
  if (!key) return null
  return database.getCollection('transactions').find(tx => tx.userId === userId && tx.idempotencyKey === key)
}

async function verifyPin(user, pin) {
  if (!user.pinHash) return true
  return bcrypt.compare(String(pin || ''), user.pinHash)
}

function postTransaction(user, details) {
  const now = new Date().toISOString()
  const balanceBefore = Number(user.balance || 0)
  const balanceAfter = details.type === 'credit' ? balanceBefore + details.amount : balanceBefore - details.amount
  if (balanceAfter < 0) return null

  const tx = {
    id: database.generateId('tx'),
    userId: user.id,
    amount: details.amount,
    type: details.type,
    category: details.category,
    title: details.title,
    status: 'success',
    balanceBefore,
    balanceAfter,
    date: now,
    ...details.metadata
  }

  user.balance = balanceAfter
  user.updatedAt = now
  database.getCollection('transactions').push(tx)
  database.createNotification(
    user.id,
    details.title,
    `${details.type === 'credit' ? 'Credit' : 'Debit'} of ₦${details.amount.toLocaleString()} completed successfully.`,
    details.type === 'credit' ? 'success' : 'payment'
  )
  database.save()
  return tx
}

function paystackRequest(path, options = {}) {
  const secretKey = process.env.PAYSTACK_SECRET_KEY
  if (!secretKey) throw new Error('PAYSTACK_SECRET_KEY is not configured')
  return fetch(`${PAYSTACK_API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  })
}

// GET /api/wallet - Wallet overview
router.get('/', requireAuth, (req, res) => {
  const user = req.user
  const txs = database.getCollection('transactions')
    .filter(t => t.userId === user.id)
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
    .slice(0, 10)

  res.json({
    balance: user.balance,
    cashbackBalance: user.cashbackBalance || 0,
    accountNumber: user.accountNumber,
    bankName: user.bankName,
    recentTransactions: txs
  })
})

// GET /api/wallet/transactions
router.get('/transactions', requireAuth, (req, res) => {
  const { type, category, limit = 50, offset = 0 } = req.query
  let txs = database.getCollection('transactions').filter(t => t.userId === req.userId)

  if (type) txs = txs.filter(t => t.type === type)
  if (category) txs = txs.filter(t => t.category === category)

  txs.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
  const total = txs.length
  txs = txs.slice(Number(offset), Number(offset) + Number(limit))

  res.json({ transactions: txs, total, limit: Number(limit), offset: Number(offset) })
})

// GET /api/wallet/transactions/:id
router.get('/transactions/:id', requireAuth, (req, res) => {
  const tx = database.getCollection('transactions').find(t => t.id === req.params.id && t.userId === req.userId)
  if (!tx) return res.status(404).json({ error: 'Transaction not found' })
  res.json({ transaction: tx })
})

// POST /api/wallet/paystack/initialize
router.post('/paystack/initialize', requireAuth, async (req, res) => {
  try {
    const amount = parseAmount(req.body.amount)
    if (!amount) return res.status(400).json({ error: 'Enter a valid whole-number amount not exceeding ₦10,000,000' })

    const callbackUrl = process.env.APP_URL || req.body.callbackUrl
    if (!callbackUrl || !/^https?:\/\//i.test(callbackUrl)) {
      return res.status(400).json({ error: 'A valid payment callback URL is required' })
    }

    const reference = `OGX-${req.user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const response = await paystackRequest('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({
        email: req.user.email,
        amount: amount * 100,
        currency: 'NGN',
        reference,
        callback_url: `${callbackUrl.replace(/\/$/, '')}?payment=paystack&reference=${encodeURIComponent(reference)}`,
        metadata: { userId: req.user.id, walletAmount: amount, purpose: 'wallet_funding' }
      })
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || !data.status) {
      return res.status(502).json({ error: data.message || 'Paystack could not initialize the payment' })
    }
    res.json({ authorizationUrl: data.data.authorization_url, reference: data.data.reference })
  } catch (err) {
    console.error('Paystack initialize error:', err)
    res.status(503).json({ error: err.message || 'Paystack is unavailable' })
  }
})

// GET /api/wallet/paystack/verify/:reference
router.get('/paystack/verify/:reference', requireAuth, async (req, res) => {
  try {
    const reference = String(req.params.reference)
    const existing = database.getCollection('transactions').find(tx =>
      tx.userId === req.user.id && tx.reference === reference
    )
    if (existing) return res.json({ message: 'Payment already credited', transaction: existing, balance: req.user.balance })

    const response = await paystackRequest(`/transaction/verify/${encodeURIComponent(reference)}`)
    const data = await response.json().catch(() => ({}))
    const payment = data.data
    if (!response.ok || !data.status || payment?.status !== 'success') {
      return res.status(400).json({ error: payment?.gateway_response || data.message || 'Payment was not successful' })
    }
    if (payment.customer?.email?.toLowerCase() !== req.user.email.toLowerCase()) {
      return res.status(403).json({ error: 'Payment does not belong to this account' })
    }

    const metadata = payment.metadata || {}
    if (metadata.userId !== req.user.id || metadata.purpose !== 'wallet_funding') {
      return res.status(403).json({ error: 'Payment is not a valid wallet funding transaction' })
    }

    const amount = Math.round(Number(payment.amount) / 100)
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount !== Number(metadata.walletAmount)) {
      return res.status(400).json({ error: 'Payment amount could not be validated' })
    }
    const transaction = postTransaction(req.user, {
      amount,
      type: 'credit',
      category: 'Funding',
      title: 'Wallet Funding via Paystack',
      metadata: { method: 'Paystack', reference, gatewayResponse: payment.gateway_response }
    })
    res.json({ message: 'Payment verified and wallet credited', transaction, balance: req.user.balance })
  } catch (err) {
    console.error('Paystack verify error:', err)
    res.status(503).json({ error: err.message || 'Paystack verification failed' })
  }
})

// POST /api/wallet/fund
router.post('/fund', requireAuth, (req, res) => {
  res.status(410).json({ error: 'Direct wallet funding is disabled. Start a Paystack checkout instead.' })
})

// POST /api/wallet/withdraw
router.post('/withdraw', requireAuth, async (req, res) => {
  const { amount, pin, bankId } = req.body
  const user = req.user
  const parsedAmount = parseAmount(amount)
  const key = idempotencyKey(req)

  if (!parsedAmount) {
    return res.status(400).json({ error: 'Amount must be a positive whole number not exceeding ₦10,000,000' })
  }

  if (user.balance < parsedAmount) {
    return res.status(400).json({ error: 'Insufficient balance' })
  }

  const existing = findExistingTransaction(user.id, key)
  if (existing) return res.status(200).json({ message: 'Withdrawal already processed', transaction: existing, balance: user.balance })
  if (!(await verifyPin(user, pin))) return res.status(401).json({ error: 'Invalid PIN' })

  const tx = postTransaction(user, {
    amount: parsedAmount,
    type: 'debit',
    category: 'Withdrawal',
    title: 'Cashout',
    metadata: { bankId: bankId || null, idempotencyKey: key }
  })

  res.status(201).json({ message: 'Withdrawal successful', transaction: tx, balance: user.balance })
})

// POST /api/wallet/transfer
router.post('/transfer', requireAuth, async (req, res) => {
  const { recipient, accountNumber, bank, amount, pin, note } = req.body
  const user = req.user
  const parsedAmount = parseAmount(amount)
  const key = idempotencyKey(req)

  if (!recipient || !parsedAmount) {
    return res.status(400).json({ error: 'Recipient and a valid whole-number amount are required' })
  }

  const recipientIdentifier = String(recipient).trim().toLowerCase()
  const ogxpayRecipient = database.getCollection('users').find(candidate =>
    candidate.id !== user.id && (
      candidate.email.toLowerCase() === recipientIdentifier ||
      candidate.phone === String(recipient).trim() ||
      (candidate.username && candidate.username.toLowerCase() === recipientIdentifier) ||
      candidate.accountNumber === String(recipient).trim()
    )
  )
  if (!ogxpayRecipient) return res.status(404).json({ error: 'Recipient must be an existing OGXpay user' })

  if (user.balance < parsedAmount) {
    return res.status(400).json({ error: 'Insufficient balance' })
  }

  const existing = findExistingTransaction(user.id, key)
  if (existing) return res.status(200).json({ message: 'Transfer already processed', transaction: existing, balance: user.balance })
  if (!(await verifyPin(user, pin))) return res.status(401).json({ error: 'Invalid PIN' })

  const tx = postTransaction(user, {
    amount: parsedAmount,
    type: 'debit',
    category: 'Transfer',
    title: `Transfer to ${recipient}`,
    metadata: { recipient, accountNumber: accountNumber || null, bank: bank || null, note: note || '', idempotencyKey: key }
  })

  res.status(201).json({ message: 'Transfer successful', transaction: tx, balance: user.balance })
})

export default router