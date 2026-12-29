import { Router } from 'express'
import bcrypt from 'bcryptjs'
import database from '../db/database.js'
import { signToken, requireAuth } from '../middleware/auth.js'

const router = Router()

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { username, fullName, email, phone, password, pin } = req.body

    if (!username || !fullName || !email || !password) {
      return res.status(400).json({ error: 'Username, full name, email and password are required' })
    }

    const existing = database.getCollection('users').find(u => u.email.toLowerCase() === email.toLowerCase())
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' })
    }

    const usernameTaken = database.getCollection('users').some(u => u.username && u.username.toLowerCase() === username.toLowerCase())
    if (usernameTaken) {
      return res.status(409).json({ error: 'That username is already taken' })
    }

    const passwordHash = await bcrypt.hash(password, 10)
    const pinHash = pin ? await bcrypt.hash(String(pin), 10) : null

    const now = new Date().toISOString()
    const user = {
      id: database.generateId('usr'),
      username,
      fullName,
      email,
      phone: phone || '',
      passwordHash,
      pinHash,
      balance: 0,
      cashbackBalance: 0,
      welcomeBonusBalance: 0,
      welcomeBonusClaimed: false,
      accountNumber: '7' + Math.floor(100000000 + Math.random() * 899999999),
      bankName: 'OGXpay',
      tier: 'Silver',
      loyaltyPoints: 0,
      pointsToNextTier: 10000,
      referralCode: 'OGX' + Math.random().toString(36).substr(2, 8).toUpperCase(),
      referralEarnings: 0,
      friendsReferred: 0,
      avatar: null,
      role: 'user',
      settings: {
        biometric: false,
        alerts: true,
        deviceLock: true,
        emailCodes: false,
        pinReminder: true,
        notifications: {
          transactions: true,
          transfers: true,
          deposits: true,
          withdrawals: true,
          bills: true,
          cashback: true,
          promotions: true,
          security: true,
          budgetAlerts: true,
          pushNotifications: true,
          emailNotifications: true,
          smsNotifications: true
        },
        autoLock: { enabled: true, timeoutMinutes: 5 },
        otp: { enabled: true, method: 'SMS', requireForAmount: 50000 }
      },
      isLocked: false,
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now
    }

    database.insert('users', user)
  database.createNotification(user.id, '🎁 Welcome to OGXpay! 🎉', 'Your account has been created successfully.', 'success')

    const token = signToken(user)
    const { passwordHash: _ph, pinHash: _pinh, ...safeUser } = user
    res.status(201).json({ token, user: safeUser })
  } catch (err) {
    console.error('Register error:', err)
    res.status(500).json({ error: 'Registration failed' })
  }
})

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, identifier, password } = req.body
    const loginIdentifier = String(identifier || email || '').trim()

    if (!loginIdentifier || !password) {
      return res.status(400).json({ error: 'Phone number or email and password are required' })
    }

    const normalizedIdentifier = loginIdentifier.toLowerCase()
    const user = database.getCollection('users').find(u =>
      u.email.toLowerCase() === normalizedIdentifier ||
      u.phone === loginIdentifier ||
      (u.username && u.username.toLowerCase() === normalizedIdentifier)
    )
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    if (user.isLocked) {
      return res.status(403).json({ error: 'Account is locked. Please contact support.' })
    }

    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1
      if (user.failedLoginAttempts >= 5) {
        user.isLocked = true
      }
      database.save()
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    user.failedLoginAttempts = 0
    user.updatedAt = new Date().toISOString()
    database.save()

    const token = signToken(user)
    const { passwordHash: _ph, pinHash: _pinh, ...safeUser } = user
    res.json({ token, user: safeUser })
  } catch (err) {
    console.error('Login error:', err)
    res.status(500).json({ error: 'Login failed' })
  }
})

// POST /api/auth/verify-pin
router.post('/verify-pin', requireAuth, async (req, res) => {
  try {
    const { pin } = req.body
    if (!pin) {
      return res.status(400).json({ error: 'PIN is required' })
    }

    const user = req.user
    if (!user.pinHash) {
      return res.status(400).json({ error: 'No PIN set for this account' })
    }

    const valid = await bcrypt.compare(String(pin), user.pinHash)
    if (!valid) {
      return res.status(401).json({ error: 'Invalid PIN' })
    }

    res.json({ valid: true })
  } catch (err) {
    console.error('Verify PIN error:', err)
    res.status(500).json({ error: 'PIN verification failed' })
  }
})

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  const { passwordHash: _ph, pinHash: _pinh, ...safeUser } = req.user
  res.json({ user: safeUser })
})

export default router