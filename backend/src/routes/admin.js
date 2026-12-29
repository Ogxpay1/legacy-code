import { Router } from 'express'
import bcrypt from 'bcryptjs'
import database from '../db/database.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' })
  }
  next()
}

function serializeUser(user) {
  return {
    id: user.id,
    name: user.fullName,
    email: user.email,
    phone: user.phone || '',
    status: user.isLocked ? 'Locked' : 'Active',
    tier: user.tier || 'Silver',
    balance: Number(user.balance || 0),
    joined: user.createdAt
  }
}

function recordAudit(req, action, description, related = '') {
  return database.insert('adminAuditLogs', {
    id: database.generateId('audit'),
    adminId: req.user.id,
    adminEmail: req.user.email,
    action,
    createdAt: new Date().toISOString(),
    related: String(related).slice(0, 200),
    description: String(description).slice(0, 500)
  })
}

router.get('/overview', requireAuth, requireAdmin, (req, res) => {
  const users = database.getCollection('users')
  const customerUsers = users.filter(user => user.role !== 'admin')
  const transactions = database.getCollection('transactions')
  const activeUsers = customerUsers.filter(user => !user.isLocked).length
  const lockedUsers = customerUsers.filter(user => user.isLocked).length
  const totalBalance = customerUsers.reduce((sum, user) => sum + Number(user.balance || 0), 0)
  const totalCashback = customerUsers.reduce((sum, user) => sum + Number(user.cashbackBalance || 0), 0)
  const transactionVolume = transactions.reduce((sum, transaction) => sum + Math.abs(Number(transaction.amount || 0)), 0)
  const todayKey = new Date().toISOString().slice(0, 10)
  const todayTransactions = transactions.filter(transaction => String(transaction.createdAt || transaction.date || '').startsWith(todayKey))
  const recentUsers = [...customerUsers]
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .slice(0, 6)
    .map(serializeUser)
  const recentTransactions = [...transactions]
    .sort((a, b) => new Date(b.createdAt || b.date || 0) - new Date(a.createdAt || a.date || 0))
    .slice(0, 8)
    .map(transaction => {
      const user = users.find(item => item.id === transaction.userId)
      return {
        id: transaction.id,
        title: transaction.title || 'Account transaction',
        amount: Number(transaction.amount || 0),
        type: transaction.type || 'debit',
        status: transaction.status || 'Recorded',
        date: transaction.createdAt || transaction.date || null,
        user: user?.fullName || 'Unknown user'
      }
    })

  res.json({
    admin: {
      name: req.user.fullName,
      email: req.user.email
    },
    metrics: {
      totalUsers: customerUsers.length,
      activeUsers,
      lockedUsers,
      totalBalance,
      totalCashback,
      transactionVolume,
      transactionCount: transactions.length,
      todayTransactionCount: todayTransactions.length,
      todayTransactionVolume: todayTransactions.reduce((sum, transaction) => sum + Math.abs(Number(transaction.amount || 0)), 0)
    },
    recentUsers,
    recentTransactions,
    users: customerUsers.map(serializeUser)
  })
})

router.get('/transactions', requireAuth, requireAdmin, (req, res) => {
  const users = database.getCollection('users')
  const transactions = [...database.getCollection('transactions')]
    .sort((a, b) => new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0))
    .map(transaction => {
      const user = users.find(item => item.id === transaction.userId)
      return {
        id: transaction.id,
        userId: transaction.userId,
        user: user?.fullName || 'Unknown user',
        category: transaction.category || '',
        title: transaction.title || 'Account transaction',
        amount: Number(transaction.amount || 0),
        type: transaction.type || 'debit',
        status: transaction.status || 'Recorded',
        reference: transaction.reference || transaction.id,
        method: transaction.method || '',
        network: transaction.network || '',
        phone: transaction.phone || '',
        plan: transaction.plan || '',
        asset: transaction.asset || '',
        side: transaction.side || '',
        price: Number(transaction.price || 0),
        date: transaction.date || transaction.createdAt || null
      }
    })

  res.json({ transactions, total: transactions.length })
})

router.get('/users/:id', requireAuth, requireAdmin, (req, res) => {
  const user = database.findById('users', req.params.id)
  if (!user) return res.status(404).json({ error: 'User not found' })

  const transactions = database.getCollection('transactions')
    .filter(transaction => transaction.userId === user.id)
    .sort((a, b) => new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0))
    .map(transaction => ({
      id: transaction.id,
      title: transaction.title || transaction.category || 'Account transaction',
      category: transaction.category || '',
      amount: Number(transaction.amount || 0),
      type: transaction.type || 'debit',
      status: transaction.status || 'Recorded',
      reference: transaction.reference || transaction.id,
      date: transaction.date || transaction.createdAt || null
    }))

  res.json({ user: { ...serializeUser(user), transactions } })
})

router.get('/audit', requireAuth, requireAdmin, (req, res) => {
  const logs = [...database.getCollection('adminAuditLogs')]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 500)
  res.json({ logs })
})

router.post('/audit', requireAuth, requireAdmin, (req, res) => {
  const { action, description, related = '' } = req.body || {}
  const allowedActions = new Set([
    'Admin login',
    'Transaction reviewed',
    'Wallet adjustment requested',
    'Notification demo created',
    'Demo settings changed',
    'Demo security setting changed'
  ])
  if (!allowedActions.has(action) || typeof description !== 'string' || !description.trim() || description.length > 500) {
    return res.status(400).json({ error: 'A valid admin action and description are required' })
  }
  const log = recordAudit(req, action, description.trim(), related)
  res.status(201).json({ log })
})

router.post('/security/password', requireAuth, requireAdmin, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {}
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 12 || newPassword.length > 128) {
    return res.status(400).json({ error: 'Enter your current password and a new password of 12 to 128 characters' })
  }

  const valid = await bcrypt.compare(currentPassword, req.user.passwordHash)
  if (!valid) return res.status(401).json({ error: 'Current password is incorrect' })

  req.user.passwordHash = await bcrypt.hash(newPassword, 12)
  req.user.updatedAt = new Date().toISOString()
  database.save()
  recordAudit(req, 'Admin password changed', 'Administrator password updated successfully.', req.user.email)
  res.json({ message: 'Admin password updated' })
})

router.patch('/users/:id/status', requireAuth, requireAdmin, (req, res) => {
  const { locked } = req.body || {}
  if (typeof locked !== 'boolean') {
    return res.status(400).json({ error: 'locked must be a boolean' })
  }
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot change your own admin status' })
  }

  const user = database.findById('users', req.params.id)
  if (!user) return res.status(404).json({ error: 'User not found' })

  user.isLocked = locked
  user.updatedAt = new Date().toISOString()
  database.save()
  recordAudit(req, locked ? 'User suspended' : 'User activated', `${locked ? 'Suspended' : 'Activated'} account for ${user.email}.`, user.id)
  res.json({ user: serializeUser(user) })
})

export default router
