import { Router } from 'express'
import database from '../db/database.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// ── Referrals ────────────────────────────────────────────────
// GET /api/community/referral
router.get('/referral', requireAuth, (req, res) => {
  const user = req.user
  const code = database.getCollection('referralCodes').find(r => r.userId === user.id)

  res.json({
    code: code ? code.code : user.referralCode,
    friendsCount: user.friendsReferred || 0,
    earnings: user.referralEarnings || 0
  })
})

// POST /api/community/referral/apply
router.post('/referral/apply', requireAuth, (req, res) => {
  const { code } = req.body
  const user = req.user

  if (!code) return res.status(400).json({ error: 'Referral code is required' })

  const ref = database.getCollection('referralCodes').find(r => r.code.toUpperCase() === code.toUpperCase())
  if (!ref) return res.status(404).json({ error: 'Invalid referral code' })
  if (ref.userId === user.id) return res.status(400).json({ error: 'Cannot use your own referral code' })

  // Reward the referrer
  const referrer = database.findById('users', ref.userId)
  if (referrer) {
    referrer.referralEarnings = (referrer.referralEarnings || 0) + 5000
    referrer.friendsReferred = (referrer.friendsReferred || 0) + 1
    ref.count = (ref.count || 0) + 1
    ref.earnings = (ref.earnings || 0) + 5000
  }

  // Reward the new user
  user.balance = (user.balance || 0) + 2500
  user.updatedAt = new Date().toISOString()
  database.save()

  res.json({ message: 'Referral applied! You earned ₦2,500', balance: user.balance })
})

// ── Payment Links ────────────────────────────────────────────
// GET /api/community/payment-links
router.get('/payment-links', requireAuth, (req, res) => {
  const links = database.getCollection('paymentLinks').filter(l => l.userId === req.userId)
  res.json({ paymentLinks: links })
})

// POST /api/community/payment-links
router.post('/payment-links', requireAuth, (req, res) => {
  const { purpose, amount } = req.body

  if (!purpose || !amount || Number(amount) <= 0) {
    return res.status(400).json({ error: 'Purpose and valid amount are required' })
  }

  const link = {
    id: database.generateId('link'),
    userId: req.userId,
    purpose,
    amount: Number(amount),
    link: 'ogxpay.link/' + Math.random().toString(36).substr(2, 9),
    status: 'Active',
    created: new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
    createdAt: new Date().toISOString()
  }

  database.insert('paymentLinks', link)
  res.status(201).json({ paymentLink: link })
})

// POST /api/community/payment-links/:id/deactivate
router.post('/payment-links/:id/deactivate', requireAuth, (req, res) => {
  const link = database.getCollection('paymentLinks').find(l => l.id === req.params.id && l.userId === req.userId)
  if (!link) return res.status(404).json({ error: 'Payment link not found' })
  link.status = link.status === 'Active' ? 'Inactive' : 'Active'
  database.save()
  res.json({ paymentLink: link })
})

// ── Loans ────────────────────────────────────────────────────
// GET /api/community/loans
router.get('/loans', requireAuth, (req, res) => {
  const loans = database.getCollection('loanRequests').filter(l => l.userId === req.userId)
  res.json({ loans })
})

// POST /api/community/loans
router.post('/loans', requireAuth, (req, res) => {
  const { amount, term = '3 months', rate = 2.5 } = req.body

  if (!amount || Number(amount) <= 0) {
    return res.status(400).json({ error: 'A valid amount is required' })
  }

  const loan = {
    id: database.generateId('loan'),
    userId: req.userId,
    amount: Number(amount),
    term,
    rate: Number(rate),
    status: 'Pending',
    appliedDate: new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
    createdAt: new Date().toISOString()
  }

  database.insert('loanRequests', loan)
  res.status(201).json({ loan })
})

// ── Escrow ───────────────────────────────────────────────────
// GET /api/community/escrow
router.get('/escrow', requireAuth, (req, res) => {
  const escrows = database.getCollection('escrowTransactions').filter(e => e.userId === req.userId)
  res.json({ escrowTransactions: escrows })
})

// POST /api/community/escrow
router.post('/escrow', requireAuth, (req, res) => {
  const { title, amount, party } = req.body
  const user = req.user

  if (!title || !amount || Number(amount) <= 0 || !party) {
    return res.status(400).json({ error: 'Title, party and valid amount are required' })
  }

  if (user.balance < amount) {
    return res.status(400).json({ error: 'Insufficient balance' })
  }

  const now = new Date().toISOString()
  const escrow = {
    id: database.generateId('esc'),
    userId: user.id,
    title,
    amount: Number(amount),
    party,
    status: 'In Escrow',
    createdAt: now,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  }

  user.balance -= Number(amount)
  user.updatedAt = now

  const tx = {
    id: database.generateId('tx'),
    userId: user.id,
    title: `Escrow: ${title}`,
    amount: Number(amount),
    type: 'debit',
    category: 'Escrow',
    escrowId: escrow.id,
    date: now,
    status: 'success'
  }

  database.insert('escrowTransactions', escrow)
  database.insert('transactions', tx)
  database.save()

  res.status(201).json({ escrow, balance: user.balance, transaction: tx })
})

// POST /api/community/escrow/:id/release
router.post('/escrow/:id/release', requireAuth, (req, res) => {
  const escrow = database.getCollection('escrowTransactions').find(e => e.id === req.params.id && e.userId === req.userId)
  if (!escrow) return res.status(404).json({ error: 'Escrow transaction not found' })
  escrow.status = 'Released'
  database.save()
  res.json({ escrow })
})

// ── Remittance ───────────────────────────────────────────────
// GET /api/community/remittance
router.get('/remittance', requireAuth, (req, res) => {
  const remits = database.getCollection('remittanceTransfers').filter(r => r.userId === req.userId)
  res.json({ remittanceTransfers: remits })
})

// POST /api/community/remittance
router.post('/remittance', requireAuth, (req, res) => {
  const { country, recipient, amount, fee = 500 } = req.body
  const user = req.user

  if (!country || !recipient || !amount || Number(amount) <= 0) {
    return res.status(400).json({ error: 'Country, recipient and valid amount are required' })
  }

  const total = Number(amount) + Number(fee)
  if (user.balance < total) {
    return res.status(400).json({ error: 'Insufficient balance' })
  }

  const now = new Date().toISOString()
  const remit = {
    id: database.generateId('rem'),
    userId: user.id,
    country,
    recipient,
    amount: Number(amount),
    fee: Number(fee),
    status: 'Completed',
    createdAt: now
  }

  user.balance -= total
  user.updatedAt = now

  const tx = {
    id: database.generateId('tx'),
    userId: user.id,
    title: `Remittance to ${recipient} (${country})`,
    amount: total,
    type: 'debit',
    category: 'Remittance',
    remittanceId: remit.id,
    date: now,
    status: 'success'
  }

  database.insert('remittanceTransfers', remit)
  database.insert('transactions', tx)
  database.save()

  res.status(201).json({ remittance: remit, balance: user.balance, transaction: tx })
})

// ── Cashout Methods ──────────────────────────────────────────
// GET /api/community/cashout-methods
router.get('/cashout-methods', requireAuth, (req, res) => {
  const methods = database.getCollection('cashoutMethods').filter(c => c.userId === req.userId)
  res.json({ cashoutMethods: methods })
})

// POST /api/community/cashout-methods
router.post('/cashout-methods', requireAuth, (req, res) => {
  const { bank, account, holderName, accountType = 'Savings' } = req.body

  if (!bank || !account || !holderName) {
    return res.status(400).json({ error: 'Bank, account and holder name are required' })
  }

  const method = {
    id: database.generateId('co'),
    userId: req.userId,
    bank,
    account,
    holderName,
    accountType,
    default: false,
    createdAt: new Date().toISOString()
  }

  database.insert('cashoutMethods', method)
  res.status(201).json({ cashoutMethod: method })
})

// DELETE /api/community/cashout-methods/:id
router.delete('/cashout-methods/:id', requireAuth, (req, res) => {
  const idx = database.getCollection('cashoutMethods').findIndex(c => c.id === req.params.id && c.userId === req.userId)
  if (idx === -1) return res.status(404).json({ error: 'Cashout method not found' })
  database.getCollection('cashoutMethods').splice(idx, 1)
  database.save()
  res.json({ message: 'Cashout method removed' })
})

export default router