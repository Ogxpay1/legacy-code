import jwt from 'jsonwebtoken'
import database from '../db/database.js'

const JWT_SECRET = process.env.JWT_SECRET || 'ogxpay_dev_secret_change_me_in_production'

export function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email },
    JWT_SECRET,
    { expiresIn: '7d' }
  )
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET)
    const user = database.findById('users', payload.id)
    if (!user) {
      return res.status(401).json({ error: 'User not found' })
    }
    req.user = user
    req.userId = user.id
    next()
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }
}

export function requirePin(req, res, next) {
  const { pin } = req.body || {}
  if (!pin || String(pin).length !== 4) {
    return res.status(400).json({ error: 'A valid 4-digit PIN is required' })
  }
  req.pin = String(pin)
  next()
}