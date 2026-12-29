import { Router } from 'express'
import database from '../db/database.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// GET /api/savings/goals
router.get('/goals', requireAuth, (req, res) => {
  const goals = database.getCollection('goals').filter(g => g.userId === req.userId)
  res.json({ goals })
})

// POST /api/savings/goals
router.post('/goals', requireAuth, (req, res) => {
  const { name, target, color = '#18e06f' } = req.body

  if (!name || !target || Number(target) <= 0) {
    return res.status(400).json({ error: 'Name and valid target are required' })
  }

  const goal = {
    id: database.generateId('goal'),
    userId: req.userId,
    name,
    target: Number(target),
    saved: 0,
    color,
    createdAt: new Date().toISOString()
  }

  database.insert('goals', goal)
  res.status(201).json({ goal })
})

// POST /api/savings/goals/:id/contribute
router.post('/goals/:id/contribute', requireAuth, (req, res) => {
  const { amount } = req.body
  const user = req.user
  const goal = database.getCollection('goals').find(g => g.id === req.params.id && g.userId === req.userId)

  if (!goal) return res.status(404).json({ error: 'Goal not found' })
  if (!amount || Number(amount) <= 0) return res.status(400).json({ error: 'A valid amount is required' })
  if (user.balance < amount) return res.status(400).json({ error: 'Insufficient balance' })

  const now = new Date().toISOString()
  goal.saved = (goal.saved || 0) + Number(amount)
  user.balance -= Number(amount)

  const tx = {
    id: database.generateId('tx'),
    userId: user.id,
    title: `Save to ${goal.name}`,
    amount: Number(amount),
    type: 'debit',
    category: 'Savings',
    goalId: goal.id,
    date: now,
    status: 'success'
  }

  database.insert('transactions', tx)
  database.createNotification(user.id, tx.title, `₦${Number(amount).toLocaleString()} was added to your savings goal.`, 'success')
  database.save()

  res.json({ goal, balance: user.balance, transaction: tx })
})

// DELETE /api/savings/goals/:id
router.delete('/goals/:id', requireAuth, (req, res) => {
  const idx = database.getCollection('goals').findIndex(g => g.id === req.params.id && g.userId === req.userId)
  if (idx === -1) return res.status(404).json({ error: 'Goal not found' })
  database.getCollection('goals').splice(idx, 1)
  database.createNotification(user.id, tx.title, `₦${Number(amount).toLocaleString()} was added to your savings challenge.`, 'success')
  database.save()
  res.json({ message: 'Goal deleted' })
})

// GET /api/savings/challenges
router.get('/challenges', requireAuth, (req, res) => {
  const challenges = database.getCollection('savingsChallenges').filter(c => c.userId === req.userId)
  res.json({ challenges })
})

// POST /api/savings/challenges
router.post('/challenges', requireAuth, (req, res) => {
  const { name, target, reward = 0, days = 30, color = '#18e06f' } = req.body

  if (!name || !target || Number(target) <= 0) {
    return res.status(400).json({ error: 'Name and valid target are required' })
  }

  const challenge = {
    id: database.generateId('chal'),
    userId: req.userId,
    name,
    target: Number(target),
    saved: 0,
    reward: Number(reward),
    days: Number(days),
    currentDay: 1,
    status: 'Active',
    color,
    createdAt: new Date().toISOString()
  }

  database.insert('savingsChallenges', challenge)
  res.status(201).json({ challenge })
})

// POST /api/savings/challenges/:id/contribute
router.post('/challenges/:id/contribute', requireAuth, (req, res) => {
  const { amount } = req.body
  const user = req.user
  const challenge = database.getCollection('savingsChallenges').find(c => c.id === req.params.id && c.userId === req.userId)

  if (!challenge) return res.status(404).json({ error: 'Challenge not found' })
  if (!amount || Number(amount) <= 0) return res.status(400).json({ error: 'A valid amount is required' })
  if (user.balance < amount) return res.status(400).json({ error: 'Insufficient balance' })

  const now = new Date().toISOString()
  challenge.saved = (challenge.saved || 0) + Number(amount)
  challenge.currentDay = (challenge.currentDay || 1) + 1
  user.balance -= Number(amount)

  const tx = {
    id: database.generateId('tx'),
    userId: user.id,
    title: `Challenge: ${challenge.name}`,
    amount: Number(amount),
    type: 'debit',
    category: 'Savings',
    challengeId: challenge.id,
    date: now,
    status: 'success'
  }

  database.insert('transactions', tx)
  database.save()

  res.json({ challenge, balance: user.balance, transaction: tx })
})

export default router