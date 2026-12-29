import { Router } from 'express'
import database from '../db/database.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
const NETWORKS = new Set(['MTN', 'Airtel', 'Glo', '9mobile'])
const DATA_PLANS = {
  MTN: { '500mb': 500, '1gb': 800, '2gb': 1200, '3gb': 1500, '5gb': 2000, '10gb': 3500 },
  Airtel: { '500mb': 500, '1gb': 800, '2gb': 1200, '5gb': 2000, '10gb': 3500 },
  Glo: { '500mb': 500, '1.5gb': 700, '2.6gb': 1000, '5.8gb': 2000, '10gb': 3000 },
  '9mobile': { '500mb': 500, '1gb': 800, '2gb': 1200, '3gb': 1500, '7gb': 2500 }
}

function parseServiceAmount(value) {
  const amount = Number(value)
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null
}

function isValidPhone(phone) {
  return /^\+?234[0-9]{10}$|^0[0-9]{10}$/.test(String(phone).replace(/[\s-]/g, ''))
}

function validateServiceInput(phone, network, amount) {
  if (!isValidPhone(phone)) return 'Enter a valid Nigerian phone number'
  if (!NETWORKS.has(network)) return 'Select a valid mobile network'
  if (!amount) return 'Enter a valid whole-number amount'
  return null
}

// POST /api/services/airtime
router.post('/airtime', requireAuth, (req, res) => {
  const { phone, amount, network = 'MTN' } = req.body
  const user = req.user
  const parsedAmount = parseServiceAmount(amount)
  const validationError = validateServiceInput(phone, network, parsedAmount)

  if (validationError) return res.status(400).json({ error: validationError })

  if (user.balance < parsedAmount) {
    return res.status(400).json({ error: 'Insufficient balance' })
  }

  const now = new Date().toISOString()
  const tx = {
    id: database.generateId('tx'),
    userId: user.id,
    title: `Airtime Purchase (${network})`,
    amount: parsedAmount,
    type: 'debit',
    category: 'Airtime',
    phone,
    network,
    date: now,
    status: 'success'
  }

  user.balance -= parsedAmount
  user.updatedAt = now
  database.insert('transactions', tx)
  database.createNotification(user.id, tx.title, `₦${parsedAmount.toLocaleString()} was purchased successfully.`, 'payment')
  database.save()

  res.status(201).json({ message: 'Airtime purchased successfully', transaction: tx, balance: user.balance })
})

// POST /api/services/data
router.post('/data', requireAuth, (req, res) => {
  const { phone, plan, amount, network = 'MTN' } = req.body
  const user = req.user
  const parsedAmount = parseServiceAmount(amount)
  const validationError = validateServiceInput(phone, network, parsedAmount)

  if (validationError) return res.status(400).json({ error: validationError })
  if (!DATA_PLANS[network]?.[plan] || DATA_PLANS[network][plan] !== parsedAmount) {
    return res.status(400).json({ error: 'Select a valid data bundle for this network' })
  }

  if (user.balance < parsedAmount) {
    return res.status(400).json({ error: 'Insufficient balance' })
  }

  const now = new Date().toISOString()
  const tx = {
    id: database.generateId('tx'),
    userId: user.id,
    title: `Data Subscription (${network})`,
    amount: parsedAmount,
    type: 'debit',
    category: 'Data',
    phone,
    plan: plan || '',
    network,
    date: now,
    status: 'success'
  }

  user.balance -= parsedAmount
  user.updatedAt = now
  database.insert('transactions', tx)
  database.createNotification(user.id, tx.title, `₦${parsedAmount.toLocaleString()} was purchased successfully.`, 'payment')
  database.save()

  res.status(201).json({ message: 'Data subscription successful', transaction: tx, balance: user.balance })
})

// GET /api/services/bills
router.get('/bills', requireAuth, (req, res) => {
  const bills = database.getCollection('bills').filter(b => b.userId === req.userId)
  res.json({ bills })
})

// POST /api/services/bills
router.post('/bills', requireAuth, (req, res) => {
  const { title, amount, dueDate, provider = '' } = req.body

  if (!title || !amount || Number(amount) <= 0) {
    return res.status(400).json({ error: 'Title and valid amount are required' })
  }

  const bill = {
    id: database.generateId('bill'),
    userId: req.userId,
    title,
    amount: Number(amount),
    dueDate: dueDate || new Date().toISOString().slice(0, 10),
    status: 'Upcoming',
    provider,
    createdAt: new Date().toISOString()
  }

  database.insert('bills', bill)
  res.status(201).json({ bill })
})

// POST /api/services/bills/:id/pay
router.post('/bills/:id/pay', requireAuth, (req, res) => {
  const user = req.user
  const bill = database.getCollection('bills').find(b => b.id === req.params.id && b.userId === req.userId)

  if (!bill) return res.status(404).json({ error: 'Bill not found' })
  if (user.balance < bill.amount) return res.status(400).json({ error: 'Insufficient balance' })

  const now = new Date().toISOString()
  bill.status = 'Paid'
  user.balance -= bill.amount

  const tx = {
    id: database.generateId('tx'),
    userId: user.id,
    title: `Bill Payment: ${bill.title}`,
    amount: bill.amount,
    type: 'debit',
    category: 'Bills',
    billId: bill.id,
    date: now,
    status: 'success'
  }

  database.insert('transactions', tx)
  database.createNotification(user.id, tx.title, `₦${bill.amount.toLocaleString()} was paid successfully.`, 'payment')
  database.save()

  res.json({ message: 'Bill paid successfully', bill, balance: user.balance, transaction: tx })
})

// GET /api/services/subscriptions
router.get('/subscriptions', requireAuth, (req, res) => {
  const subs = database.getCollection('subscriptions').filter(s => s.userId === req.userId)
  res.json({ subscriptions: subs })
})

// POST /api/services/subscriptions
router.post('/subscriptions', requireAuth, (req, res) => {
  const { name, amount, frequency = 'Monthly', nextBilling } = req.body

  if (!name || !amount || Number(amount) <= 0) {
    return res.status(400).json({ error: 'Name and valid amount are required' })
  }

  const sub = {
    id: database.generateId('sub'),
    userId: req.userId,
    name,
    amount: Number(amount),
    frequency,
    nextBilling: nextBilling || new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
    status: 'Active',
    createdAt: new Date().toISOString()
  }

  database.insert('subscriptions', sub)
  res.status(201).json({ subscription: sub })
})

// DELETE /api/services/subscriptions/:id
router.delete('/subscriptions/:id', requireAuth, (req, res) => {
  const idx = database.getCollection('subscriptions').findIndex(s => s.id === req.params.id && s.userId === req.userId)
  if (idx === -1) return res.status(404).json({ error: 'Subscription not found' })
  database.getCollection('subscriptions').splice(idx, 1)
  database.save()
  res.json({ message: 'Subscription cancelled' })
})

// GET /api/services/favorites
router.get('/favorites', requireAuth, (req, res) => {
  const favs = database.getCollection('favorites').filter(f => f.userId === req.userId)
  res.json({ favorites: favs })
})

// POST /api/services/favorites
router.post('/favorites', requireAuth, (req, res) => {
  const { name, number, avatar = '👤' } = req.body

  if (!name || !number) {
    return res.status(400).json({ error: 'Name and number are required' })
  }

  const fav = {
    id: database.generateId('fav'),
    userId: req.userId,
    name,
    number,
    avatar,
    createdAt: new Date().toISOString()
  }

  database.insert('favorites', fav)
  res.status(201).json({ favorite: fav })
})

// DELETE /api/services/favorites/:id
router.delete('/favorites/:id', requireAuth, (req, res) => {
  const idx = database.getCollection('favorites').findIndex(f => f.id === req.params.id && f.userId === req.userId)
  if (idx === -1) return res.status(404).json({ error: 'Favorite not found' })
  database.getCollection('favorites').splice(idx, 1)
  database.save()
  res.json({ message: 'Favorite removed' })
})

export default router