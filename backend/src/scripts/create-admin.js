import bcrypt from 'bcryptjs'
import database from '../db/database.js'

database.load()

const email = process.env.ADMIN_EMAIL || 'admin@ogxpay.com'
const password = process.env.ADMIN_PASSWORD
const fullName = process.env.ADMIN_NAME || 'OGXpay Administrator'

async function setupAdmin() {
  if (!password || password.length < 12 || password.length > 128) {
    throw new Error('Set ADMIN_PASSWORD to a strong password between 12 and 128 characters before provisioning an admin.')
  }

  const users = database.getCollection('users')
  const existing = users.find(user => user.email.toLowerCase() === email.toLowerCase())

  if (existing) {
    existing.role = 'admin'
    existing.passwordHash = await bcrypt.hash(password, 12)
    existing.updatedAt = new Date().toISOString()
    database.save()
    console.log(`Admin access enabled for ${existing.email}`)
    return
  }

  const now = new Date().toISOString()
  const passwordHash = await bcrypt.hash(password, 12)
  database.insert('users', {
    id: database.generateId('usr'),
    username: 'ogx_admin',
    fullName,
    email,
    phone: '',
    passwordHash,
    pinHash: null,
    balance: 0,
    cashbackBalance: 0,
    welcomeBonusBalance: 0,
    welcomeBonusClaimed: true,
    accountNumber: `9${Math.floor(100000000 + Math.random() * 899999999)}`,
    bankName: 'OGXpay',
    tier: 'Admin',
    loyaltyPoints: 0,
    pointsToNextTier: 0,
    referralCode: 'OGXADMIN',
    referralEarnings: 0,
    friendsReferred: 0,
    avatar: null,
    role: 'admin',
    settings: { alerts: true },
    isLocked: false,
    failedLoginAttempts: 0,
    createdAt: now,
    updatedAt: now
  })

  console.log(`Admin account created for ${email}`)
}

setupAdmin().catch(error => {
  console.error('Admin setup failed:', error)
  process.exit(1)
})