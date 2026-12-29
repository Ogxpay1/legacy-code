import { Router } from 'express'
import bcrypt from 'bcryptjs'
import database from '../db/database.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
const PAYSTACK_API = 'https://api.paystack.co'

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

// GET /api/user/profile
router.get('/profile', requireAuth, (req, res) => {
  const { passwordHash: _ph, pinHash: _pinh, ...safeUser } = req.user
  res.json({ user: safeUser })
})

// GET /api/user/lookup?identifier=...
router.get('/lookup', requireAuth, (req, res) => {
  const identifier = String(req.query.identifier || '').trim()
  const normalized = identifier.toLowerCase()
  const recipient = database.getCollection('users').find(user =>
    user.id !== req.userId && (
      user.email.toLowerCase() === normalized ||
      user.phone === identifier ||
      (user.username && user.username.toLowerCase() === normalized) ||
      user.accountNumber === identifier
    )
  )
  if (!recipient) return res.status(404).json({ error: 'Recipient must be an existing OGXpay user' })
  res.json({ user: { id: recipient.id, username: recipient.username || '', fullName: recipient.fullName } })
})

// GET /api/user/bank-account-lookup?bank=...&accountNumber=...
router.get('/bank-account-lookup', requireAuth, async (req, res) => {
  const bank = String(req.query.bank || '').trim()
  const accountNumber = String(req.query.accountNumber || '').trim()
  if (!bank || !/^\d{10}$/.test(accountNumber)) {
    return res.status(400).json({ error: 'Bank and valid 10-digit account number are required' })
  }

  try {
      const banksResponse = await paystackRequest('/bank?country=nigeria&currency=NGN&perPage=100')
      const banksData = await banksResponse.json().catch(() => ({}))
      if (!banksResponse.ok || !banksData.status) {
        return res.status(502).json({ error: banksData.message || 'Paystack bank list could not be loaded' })
      }

      const normalizedBank = bank.toLowerCase().replace(/[^a-z0-9]/g, '')
      const matchedBank = banksData.data.find(item => {
        const name = String(item.name || '').toLowerCase().replace(/[^a-z0-9]/g, '')
        return name === normalizedBank || name.includes(normalizedBank) || normalizedBank.includes(name)
      })
      if (!matchedBank) return res.status(404).json({ error: `${bank} is not available for Paystack verification` })

      const resolveResponse = await paystackRequest(`/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(matchedBank.code)}`)
      const resolveData = await resolveResponse.json().catch(() => ({}))
      if (!resolveResponse.ok || !resolveData.status || !resolveData.data?.account_name) {
        return res.status(404).json({ error: resolveData.message || 'Account name could not be verified by Paystack' })
      }

      res.json({ accountName: resolveData.data.account_name, bank: matchedBank.name, provider: 'Paystack' })
  } catch (err) {
    console.error('Bank account lookup error:', err)
    res.status(503).json({ error: err.message || 'Paystack account verification is unavailable' })
  }
})

// PUT /api/user/profile
router.put('/profile', requireAuth, (req, res) => {
  const { fullName, phone, avatar } = req.body
  const user = req.user

  if (fullName) user.fullName = fullName
  if (phone !== undefined) user.phone = phone
  if (avatar !== undefined) user.avatar = avatar
  user.updatedAt = new Date().toISOString()

  database.save()
  const { passwordHash: _ph, pinHash: _pinh, ...safeUser } = user
  res.json({ user: safeUser })
})

// PUT /api/user/password
router.put('/password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body
  const user = req.user

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current and new password are required' })
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash)
  if (!valid) {
    return res.status(401).json({ error: 'Current password is incorrect' })
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10)
  user.updatedAt = new Date().toISOString()
  database.save()

  res.json({ message: 'Password updated successfully' })
})

// POST /api/user/deactivate
router.post('/deactivate', requireAuth, (req, res) => {
  const user = req.user
  user.isLocked = true
  user.deactivatedAt = new Date().toISOString()
  user.updatedAt = user.deactivatedAt
  database.save()
  res.json({ message: 'Account deactivated successfully' })
})

// PUT /api/user/pin
router.put('/pin', requireAuth, async (req, res) => {
  const { currentPin, newPin } = req.body
  const user = req.user

  if (!currentPin || !newPin) {
    return res.status(400).json({ error: 'Current and new PIN are required' })
  }

  if (user.pinHash) {
    const valid = await bcrypt.compare(String(currentPin), user.pinHash)
    if (!valid) {
      return res.status(401).json({ error: 'Current PIN is incorrect' })
    }
  }

  user.pinHash = await bcrypt.hash(String(newPin), 10)
  user.updatedAt = new Date().toISOString()
  database.save()

  res.json({ message: 'PIN updated successfully' })
})

// GET /api/user/transactions
router.get('/transactions', requireAuth, (req, res) => {
  const { type, category, limit = 50, offset = 0 } = req.query
  let txs = database.getCollection('transactions').filter(t => t.userId === req.userId)

  if (type) txs = txs.filter(t => t.type === type)
  if (category) txs = txs.filter(t => t.category === category)

  txs.sort((a, b) => new Date(b.date) - new Date(a.date))
  const total = txs.length
  txs = txs.slice(Number(offset), Number(offset) + Number(limit))

  res.json({ transactions: txs, total, limit: Number(limit), offset: Number(offset) })
})

// GET /api/user/notifications
router.get('/notifications', requireAuth, (req, res) => {
  const notifs = database.getCollection('notifications')
    .filter(n => n.userId === req.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  res.json({ notifications: notifs })
})

// PUT /api/user/notifications/:id/read
router.put('/notifications/:id/read', requireAuth, (req, res) => {
  const notif = database.getCollection('notifications').find(n => n.id === req.params.id && n.userId === req.userId)
  if (!notif) return res.status(404).json({ error: 'Notification not found' })
  notif.read = true
  notif.unread = false
  database.save()
  res.json({ notification: notif })
})

// PUT /api/user/notifications/read-all
router.put('/notifications/read-all', requireAuth, (req, res) => {
  const notifs = database.getCollection('notifications').filter(n => n.userId === req.userId)
  notifs.forEach(n => { n.read = true; n.unread = false })
  database.save()
  res.json({ message: 'All notifications marked as read' })
})

// GET /api/user/settings
router.get('/settings', requireAuth, (req, res) => {
  res.json({ settings: req.user.settings || {} })
})

// PUT /api/user/settings
router.put('/settings', requireAuth, (req, res) => {
  const user = req.user
  user.settings = { ...user.settings, ...req.body }
  user.updatedAt = new Date().toISOString()
  database.save()
  res.json({ settings: user.settings })
})

// GET /api/user/security-logs
router.get('/security-logs', requireAuth, (req, res) => {
  const logs = database.getCollection('securityLogs')
    .filter(l => l.userId === req.userId)
    .sort((a, b) => new Date(b.time) - new Date(a.time))
    .slice(0, 20)
  res.json({ logs })
})

export default router