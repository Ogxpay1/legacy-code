import bcrypt from 'bcryptjs'
import database from '../db/database.js'

database.load()

async function seed() {
  database.reset()

  const now = new Date().toISOString()
  const passwordHash = await bcrypt.hash('password123', 10)
  const pinHash = await bcrypt.hash('1234', 10)

  const demoUser = {
    id: 'usr_demo',
    fullName: 'Ademola Sheriffdeen',
    email: 'officialog@ogxpay.com',
    phone: '+234 812 345 6789',
    passwordHash,
    pinHash,
    balance: 245000,
    cashbackBalance: 12500,
    accountNumber: '7123456789',
    bankName: 'OGXpay',
    tier: 'Silver',
    loyaltyPoints: 4250,
    pointsToNextTier: 5750,
    referralCode: 'OGXADEM118',
    referralEarnings: 45000,
    friendsReferred: 3,
    avatar: null,
    settings: {
      biometric: true,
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

  database.insert('users', demoUser)

  // ── Transactions (matches frontend demo) ──────────────────
  const transactions = [
    { id: 'tx_1001', userId: 'usr_demo', title: 'Wallet Funding', amount: 10000, type: 'credit', category: 'Funding', date: 'Today, 09:42 AM', status: 'success' },
    { id: 'tx_1002', userId: 'usr_demo', title: 'Airtime Purchase', amount: 1500, type: 'debit', category: 'Airtime', date: 'Yesterday, 08:10 PM', status: 'success' },
    { id: 'tx_1003', userId: 'usr_demo', title: 'Data Subscription', amount: 2000, type: 'debit', category: 'Data', date: 'Mon, 11:20 AM', status: 'success' },
    { id: 'tx_1004', userId: 'usr_demo', title: 'Send to Mama', amount: 5000, type: 'debit', category: 'Transfer', date: 'Sun, 04:15 PM', status: 'success' },
    { id: 'tx_1005', userId: 'usr_demo', title: 'Salary Credit', amount: 150000, type: 'credit', category: 'Income', date: 'Fri, 09:00 AM', status: 'success' },
    { id: 'tx_1006', userId: 'usr_demo', title: 'Groceries', amount: 8500, type: 'debit', category: 'Shopping', date: 'Thu, 06:30 PM', status: 'success' },
    { id: 'tx_1007', userId: 'usr_demo', title: 'Electricity Bill', amount: 8500, type: 'debit', category: 'Bills', date: 'Wed, 10:12 AM', status: 'success' },
    { id: 'tx_1008', userId: 'usr_demo', title: 'Cashback Reward', amount: 1250, type: 'credit', category: 'Rewards', date: 'Tue, 07:45 PM', status: 'success' }
  ]
  transactions.forEach(t => database.insert('transactions', t))

  // ── Savings goals ──────────────────────────────────────────
  const goals = [
    { id: 'goal_rent', userId: 'usr_demo', name: 'Rent Savings', target: 300000, saved: 180000, color: '#18e06f', createdAt: now },
    { id: 'goal_travel', userId: 'usr_demo', name: 'Holiday Fund', target: 200000, saved: 95000, color: '#56d5ff', createdAt: now },
    { id: 'goal_emergency', userId: 'usr_demo', name: 'Emergency', target: 150000, saved: 120000, color: '#f7c948', createdAt: now }
  ]
  goals.forEach(g => database.insert('goals', g))

  // ── Virtual cards ──────────────────────────────────────────
  const cards = [
    { id: 'card_01', userId: 'usr_demo', cardNumber: '5234 9876 5432 1098', cvv: '818', expiry: '12/26', balance: 50000, status: 'Active', type: 'Premium', created: 'Aug 10' },
    { id: 'card_02', userId: 'usr_demo', cardNumber: '5234 1111 2222 3333', cvv: '911', expiry: '09/26', balance: 25000, status: 'Active', type: 'Standard', created: 'Jul 20' }
  ]
  cards.forEach(c => database.insert('virtualCards', c))

  // ── Bills ──────────────────────────────────────────────────
  const bills = [
    { id: 'bill_01', userId: 'usr_demo', title: 'Electricity Bill', amount: 8500, dueDate: '2026-08-25', status: 'Upcoming', provider: 'IKEDC' },
    { id: 'bill_02', userId: 'usr_demo', title: 'Internet Bill', amount: 3500, dueDate: '2026-08-22', status: 'Urgent', provider: 'Spectranet' },
    { id: 'bill_03', userId: 'usr_demo', title: 'Water Bill', amount: 2200, dueDate: '2026-09-02', status: 'Upcoming', provider: 'Lagos Water' }
  ]
  bills.forEach(b => database.insert('bills', b))

  // ── Subscriptions ──────────────────────────────────────────
  const subscriptions = [
    { id: 'sub_01', userId: 'usr_demo', name: 'Netflix', amount: 2200, frequency: 'Monthly', nextBilling: 'Aug 25', status: 'Active' },
    { id: 'sub_02', userId: 'usr_demo', name: 'Spotify', amount: 999, frequency: 'Monthly', nextBilling: 'Aug 20', status: 'Active' },
    { id: 'sub_03', userId: 'usr_demo', name: 'Gym Membership', amount: 5000, frequency: 'Monthly', nextBilling: 'Sep 02', status: 'Active' }
  ]
  subscriptions.forEach(s => database.insert('subscriptions', s))

  // ── Favorites ──────────────────────────────────────────────
  const favorites = [
    { id: 'fav_01', userId: 'usr_demo', name: 'Mama', number: '+234 812 111 2222', avatar: '👵' },
    { id: 'fav_02', userId: 'usr_demo', name: 'Brother Seun', number: '+234 907 333 4444', avatar: '👨' },
    { id: 'fav_03', userId: 'usr_demo', name: 'Best Friend Ada', number: '+234 814 555 6666', avatar: '👩' }
  ]
  favorites.forEach(f => database.insert('favorites', f))

  // ── Payment links ──────────────────────────────────────────
  const paymentLinks = [
    { id: 'link_01', userId: 'usr_demo', purpose: 'Rent Payment', amount: 150000, link: 'ogxpay.link/abc123xyz', status: 'Active', created: 'Aug 15' },
    { id: 'link_02', userId: 'usr_demo', purpose: 'Group Dinner', amount: 28500, link: 'ogxpay.link/def456uvw', status: 'Paid', created: 'Aug 10' }
  ]
  paymentLinks.forEach(l => database.insert('paymentLinks', l))

  // ── Loan requests ──────────────────────────────────────────
  const loans = [
    { id: 'loan_01', userId: 'usr_demo', amount: 50000, term: '3 months', rate: 2.5, status: 'Approved', approvalDate: 'Aug 16' },
    { id: 'loan_02', userId: 'usr_demo', amount: 100000, term: '6 months', rate: 3, status: 'Pending', appliedDate: 'Aug 18' }
  ]
  loans.forEach(l => database.insert('loanRequests', l))

  // ── Cashout methods ────────────────────────────────────────
  const cashouts = [
    { id: 'co_01', userId: 'usr_demo', bank: 'GTBank', account: '****4529', holderName: 'Ademola Sheriffdeen', accountType: 'Savings', default: true },
    { id: 'co_02', userId: 'usr_demo', bank: 'Access Bank', account: '****8843', holderName: 'Ademola Sheriffdeen', accountType: 'Current', default: false },
    { id: 'co_03', userId: 'usr_demo', bank: 'First Bank', account: '****2195', holderName: 'Ademola Sheriffdeen', accountType: 'Savings', default: false }
  ]
  cashouts.forEach(c => database.insert('cashoutMethods', c))

  // ── Recurring transfers ────────────────────────────────────
  const recurring = [
    { id: 'rec_01', userId: 'usr_demo', name: 'Rent Auto-send', amount: 150000, frequency: 'Monthly', nextRun: 'Next month, 09:00 AM', status: 'Active' }
  ]
  recurring.forEach(r => database.insert('recurringTransfers', r))

  // ── Escrow transactions ────────────────────────────────────
  const escrow = [
    { id: 'esc_01', userId: 'usr_demo', title: 'Website Development', amount: 250000, party: 'TechNova Agency', status: 'In Escrow', createdAt: now, expiresAt: '2026-09-15' }
  ]
  escrow.forEach(e => database.insert('escrowTransactions', e))

  // ── Remittance transfers ───────────────────────────────────
  const remit = [
    { id: 'rem_01', userId: 'usr_demo', country: 'Ghana', recipient: 'Kwame Mensah', amount: 50000, fee: 500, status: 'Completed', createdAt: now }
  ]
  remit.forEach(r => database.insert('remittanceTransfers', r))

  // ── Savings challenges ─────────────────────────────────────
  const challenges = [
    { id: 'chal_01', userId: 'usr_demo', name: 'Save ₦50k in 30 Days', target: 50000, saved: 15000, reward: 5000, days: 30, currentDay: 6, status: 'Active', color: '#18e06f' },
    { id: 'chal_02', userId: 'usr_demo', name: 'No-Spend Weekend', target: 20000, saved: 8000, reward: 2000, days: 7, currentDay: 3, status: 'Active', color: '#56d5ff' }
  ]
  challenges.forEach(c => database.insert('savingsChallenges', c))

  // ── Referral code ──────────────────────────────────────────
  database.insert('referralCodes', {
    id: 'ref_01',
    userId: 'usr_demo',
    code: 'OGXADEMO8',
    count: 3,
    earnings: 50000
  })

  // ── Security log ───────────────────────────────────────────
  database.insert('securityLogs', {
    id: 'log_01',
    userId: 'usr_demo',
    label: 'Account seeded',
    detail: 'Demo data initialized',
    time: now,
    status: 'Success'
  })

  database.save()

  console.log('✅ Seed complete!')
  console.log('─'.repeat(40))
  console.log('Email:    officialog@ogxpay.com')
  console.log('Password: password123')
  console.log('PIN:      1234')
  console.log('─'.repeat(40))
  console.log('Database saved to: backend/data/db.json')
}

seed().catch(err => {
  console.error('Seed failed:', err)
  process.exit(1)
})