import './style.css'

const app = document.querySelector('#app')

function passwordInput(id, placeholder, attributes = '') {
  return `<div class="password-field"><input id="${id}" class="input" type="password" placeholder="${placeholder}" ${attributes} /><button class="password-toggle" type="button" data-password-target="${id}" aria-label="Show password" title="Show password">Show</button></div>`
}

app.addEventListener('click', event => {
  const button = event.target.closest('[data-password-target]')
  if (!button) return

  const input = document.getElementById(button.dataset.passwordTarget)
  if (!input) return

  const shouldShow = input.type === 'password'
  input.type = shouldShow ? 'text' : 'password'
  button.textContent = shouldShow ? 'Hide' : 'Show'
  button.setAttribute('aria-label', `${shouldShow ? 'Hide' : 'Show'} password`)
  button.title = `${shouldShow ? 'Hide' : 'Show'} password`
})

async function authRequest(path, payload) {
  const response = await fetch(`/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Authentication request failed')
  return data
}

async function serviceRequest(path, payload) {
  const token = localStorage.getItem('ogx_token')
  if (!token) throw new Error('Please sign in again before buying a service')

  const response = await fetch(`/api/services/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(payload)
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Service purchase failed')
  return data
}

async function authenticatedRequest(path, options = {}) {
  const token = localStorage.getItem('ogx_token')
  if (!token) throw new Error('Please sign in again')
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}

async function syncWalletFromDatabase() {
  const token = localStorage.getItem('ogx_token')
  if (!token) return false

  const response = await fetch('/api/wallet', {
    headers: { Authorization: `Bearer ${token}` }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Wallet sync failed')

  balance = Number(data.balance || 0)
  cashbackBalance = Number(data.cashbackBalance || 0)
  transactions = (data.recentTransactions || []).map(tx => ({
    title: tx.title,
    amount: Number(tx.amount || 0),
    type: tx.type,
    date: tx.date ? new Date(tx.date).toLocaleString() : 'Recently'
  }))
  localStorage.setItem('ogx_balance', String(balance))
  localStorage.setItem('ogx_cashback', String(cashbackBalance))
  saveTransactions()
  const [notificationData, goalData] = await Promise.all([
    authenticatedRequest('/api/user/notifications'),
    authenticatedRequest('/api/savings/goals')
  ])
  notifications = (notificationData.notifications || []).filter(item => {
    const text = `${item.title || ''} ${item.message || ''}`.toLowerCase()
    return !/withdrawal in progress|welcome to ogxpay/i.test(text)
  })
  saveNotifications()
  goals = goalData.goals || []
  saveGoals()
  return true
}

async function startAuthenticatedSession(data) {
  localStorage.setItem('ogx_token', data.token)
  currentUser = data.user
  balance = Number(data.user.balance || 0)
  cashbackBalance = Number(data.user.cashbackBalance || 0)
  welcomeBonusBalance = Number(data.user.welcomeBonusBalance || 0)
  welcomeBonusClaimed = Boolean(data.user.welcomeBonusClaimed)
  localStorage.setItem('ogx_balance', String(balance))
  localStorage.setItem('ogx_cashback', String(cashbackBalance))
  localStorage.setItem('ogx_login_identifier', data.user.email || data.user.phone || '')
  localStorage.setItem('ogx_onboarding', 'true')
  saveUser()
  sessionStorage.removeItem('ogx_login_attempts')
  try {
    await syncWalletFromDatabase()
  } catch (error) {
    console.warn('Using local wallet data because database sync failed:', error.message)
  }
  showDashboard()
}

function clearNewAccountDemoState() {
  balance = 0
  cashbackBalance = 0
  welcomeBonusBalance = 0
  welcomeBonusClaimed = false
  transactions = []
  goals = []
  localStorage.setItem('ogx_balance', '0')
  localStorage.setItem('ogx_cashback', '0')
  localStorage.setItem('ogx_welcome_bonus', '0')
  localStorage.setItem('ogx_welcome_bonus_claimed', 'false')
  localStorage.setItem('ogx_transactions', '[]')
  localStorage.setItem('ogx_goals', '[]')
}

let balance = Number(localStorage.getItem('ogx_balance') ?? 0)
let transactions = JSON.parse(localStorage.getItem('ogx_transactions')) || []
let goals = JSON.parse(localStorage.getItem('ogx_goals')) || []
let currentUser = JSON.parse(localStorage.getItem('ogx_user') || 'null')
let cashbackBalance = Number(localStorage.getItem('ogx_cashback') ?? 0)
let welcomeBonusBalance = Number(localStorage.getItem('ogx_welcome_bonus')) || 0
let welcomeBonusClaimed = localStorage.getItem('ogx_welcome_bonus_claimed') === 'true'
let isBalanceHidden = localStorage.getItem('ogx_balance_hidden') === 'true'
let isDarkMode = localStorage.getItem('ogx_theme') !== 'light'
let securitySettings = JSON.parse(localStorage.getItem('ogx_security_settings')) || {
  biometric: true,
  alerts: true,
  deviceLock: true,
  emailCodes: false,
  pinReminder: true
}
let accountActivity = JSON.parse(localStorage.getItem('ogx_account_activity')) || []
let trustedDevices = JSON.parse(localStorage.getItem('ogx_trusted_devices')) || []
let isServicesExpanded = false
let isNotificationsOpen = false
const serviceCards = [
  { id: 'airtimeCard', label: 'Airtime', icon: '📱', target: 'showAirtime' },
  { id: 'dataCard', label: 'Data', icon: '📶', target: 'showData' },
  { id: 'tvCard', label: 'TV Subscription', icon: '📺', target: 'showTvSubscription' },
  { id: 'electricityCard', label: 'Electricity', icon: '💡', target: 'showElectricityPayment' },
  { id: 'bettingCard', label: 'Betting', icon: '🎟️', target: 'showBetting' },
  { id: 'giftCard', label: 'Gift Card', icon: '🎁', target: 'showGiftCard' },
  { id: 'savingsCard', label: 'Savings', icon: '🏦', target: 'showSavings' },
  { id: 'fundCard', label: 'Rewards', icon: '🎁', target: 'showRewards' },
  { id: 'qrCard', label: 'QR Codes', icon: '📱', target: 'showQrCodePayments' },
  { id: 'budgetCard', label: 'Budget', icon: '🧮', target: 'showAdvancedBudgetPlanner' },
  { id: 'bioCard', label: 'Biometric', icon: '👆', target: 'showBiometricLogin' },
  { id: 'devicesCard', label: 'Devices', icon: '📱', target: 'showEnhancedDeviceManagement' },
  { id: 'analyticsCard', label: 'Analytics', icon: '📊', target: 'showSpendingAnalytics' },
  { id: 'billsCard', label: 'Bills', icon: '📋', target: 'showBillReminders' },
  { id: 'referralCard', label: 'Refer & Earn', icon: '👥', target: 'showReferralProgram' },
  { id: 'subsCard', label: 'Subscriptions', icon: '🔁', target: 'showSubscriptions' },
  { id: 'supportCard', label: 'Help', icon: '💬', target: 'showSupportCenter' },
  { id: 'kycCard', label: 'KYC', icon: '🪪', target: 'showKYCFlow' },
  { id: 'verifyCard', label: 'Verify', icon: '✅', target: 'showVerificationCenter' },
  { id: 'securityCard', label: 'Security', icon: '🔐', target: 'showSecurityCenter' },
  { id: 'settingsCard', label: 'Settings', icon: '⚙️', target: 'showSettings' },
    { id: 'profileCard', label: 'Profile', icon: '👤', target: 'showProfile' },
  { id: 'securityCard', label: 'Security', icon: '🔐', target: 'showSecurityCenter' },
  { id: 'settingsCard', label: 'Settings', icon: '⚙️', target: 'showSettings' },
  { id: 'profileCard', label: 'Profile', icon: '👤', target: 'showProfile' }
]
const hiddenServiceLabels = new Set([
  'Profile', 'Security', 'Settings', 'Subscriptions', 'Help', 'KYC',
  'Savings', 'Rewards', 'QR Codes', 'Budget', 'Biometric', 'Devices',
  'Analytics', 'Bills', 'Refer & Earn', 'Verify'
])

const localBankOptions = [
  'Access Bank', 'Citibank Nigeria', 'Ecobank Nigeria', 'FCMB', 'Fidelity Bank',
  'First Bank', 'Globus Bank', 'GTCO', 'Heritage Bank', 'Jaiz Bank',
  'Keystone Bank', 'Lotus Bank', 'Parallex Bank', 'Polaris Bank',
  'Premium Trust Bank', 'Providus Bank', 'Stanbic IBTC', 'Sterling Bank',
  'SunTrust Bank', 'Titan Trust Bank', 'UBA', 'Union Bank', 'Unity Bank',
  'Wema Bank', 'Zenith Bank', 'OPay', 'PalmPay', 'Moniepoint', 'Kuda Bank',
  'VFD Microfinance Bank', 'Carbon', 'FairMoney', 'Sparkle', 'Rubies Bank'
]

const serviceTargets = {
  showWallet,
  showAirtime,
  showData,
  showTvSubscription,
  showElectricityPayment,
  showBetting,
  showGiftCard,
  showPortfolio,
  showTransactions,
  showSavings,
  showDebitCardManagement,
  showRewards,
  showInsights,
  showAddMoneyEnhanced,
  showQrCodePayments,
  showAdvancedBudgetPlanner,
  showBiometricLogin,
  showEnhancedDeviceManagement,
  showSpendingAnalytics,
  showBillReminders,
  showReferralProgram,
  showPaymentLinks,
  showTransactionExport,
  showQuickLoan,
  showSubscriptions,
  showCashoutMethods,
  showSpendingLimits,
  showAchievements,
  showLoyaltyTiers,
  showTransactionSearch,
  showFavorites,
  showMerchantOffers,
  showInvestmentPlans,
  showBudgetPlanner,
  showSavingsVault,
  showAutoSave,
  showCurrencyExchange,
  showSupportCenter,
  showKYCFlow,
  showVerificationCenter,
  showSecurityCenter,
  showSettings,
  showProfile,
  showEscrow,
  showRemittanceTransfers,
  showAutoLockSettings,
  showSavingsChallenges,
  showMonthlyReport
}

function bindServiceCards() {
  document.querySelectorAll('.service-card').forEach(card => {
    if (card.dataset.comingSoon === 'true') return
    const handler = serviceTargets[card.dataset.target]
    if (handler) card.onclick = handler
  })
}
let recurringTransfers = JSON.parse(localStorage.getItem('ogx_recurring_transfers')) || []
function getNotificationsStorageKey() {
  return `ogx_notifications_${currentUser?.id || 'guest'}`
}

function loadNotifications() {
  const stored = JSON.parse(localStorage.getItem(getNotificationsStorageKey()) || '[]')
  return Array.isArray(stored)
    ? stored.filter(item => !/withdrawal in progress|welcome to ogxpay/i.test(`${item.title || ''} ${item.message || ''}`))
    : []
}

let notifications = loadNotifications()

// Feature: Escrow Payments
let escrowTransactions = JSON.parse(localStorage.getItem('ogx_escrow_transactions')) || []

// Feature: International Remittance
let remittanceTransfers = JSON.parse(localStorage.getItem('ogx_remittance_transfers')) || []

// Feature: Auto-Lock / Session Timeout
let autoLockSettings = JSON.parse(localStorage.getItem('ogx_auto_lock_settings')) || {
  enabled: true,
  timeoutMinutes: 5
}

// Feature: Savings Challenges
let savingsChallenges = JSON.parse(localStorage.getItem('ogx_savings_challenges')) || []

// Feature: Spending Analytics
let spendingAnalytics = JSON.parse(localStorage.getItem('ogx_spending_analytics')) || {
  byCategory: { Food: 45000, Transport: 15000, Shopping: 28000, Bills: 32000, Other: 18500 },
  monthly: [25000, 32000, 28000, 45000, 38000, 52000],
  daily: { today: 8500, yesterday: 12000, week: 62000 }
}

// Feature: Bill Reminders
let billReminders = JSON.parse(localStorage.getItem('ogx_bill_reminders')) || []

// Feature: Referral Program
let referralData = JSON.parse(localStorage.getItem('ogx_referral_data')) || {
  code: 'OGX' + Math.random().toString(36).substr(2, 8).toUpperCase(),
  friendsCount: 3,
  earnings: 45000,
  invites: [
    { name: 'Chioma', status: 'Active', earned: 15000 },
    { name: 'Tunde', status: 'Active', earned: 15000 },
    { name: 'Zainab', status: 'Pending', earned: 0 }
  ]
}

// Feature: Payment Links
let paymentLinks = JSON.parse(localStorage.getItem('ogx_payment_links')) || []

// Feature: Quick Loan/Credit
let loanRequests = JSON.parse(localStorage.getItem('ogx_loan_requests')) || []

// Feature: Subscription Tracker
let subscriptions = JSON.parse(localStorage.getItem('ogx_subscriptions')) || []

// Feature: Cashout Methods
let cashoutMethods = JSON.parse(localStorage.getItem('ogx_cashout_methods')) || []

// Normalize accountType for existing users in localStorage
cashoutMethods.forEach(m => { if (!m.accountType) m.accountType = 'Savings' })

// Feature: Spending Limits
let spendingLimits = JSON.parse(localStorage.getItem('ogx_spending_limits')) || {
  daily: { limit: 50000, spent: 12500, enabled: true },
  weekly: { limit: 200000, spent: 85000, enabled: true },
  monthly: { limit: 500000, spent: 245000, enabled: true }
}

// Feature: Achievement Badges
let achievements = JSON.parse(localStorage.getItem('ogx_achievements')) || []

// Feature: Loyalty Tiers
let loyaltyTier = JSON.parse(localStorage.getItem('ogx_loyalty_tier')) || {
  tier: 'Silver',
  points: 4250,
  nextTier: 'Gold',
  pointsToNextTier: 5750,
  benefits: ['2% cashback', '1% savings interest', 'Priority support']
}

// Feature: Favorites (Frequently Used Recipients)
let favorites = JSON.parse(localStorage.getItem('ogx_favorites')) || []

// Feature: Merchant Offers
let merchantOffers = JSON.parse(localStorage.getItem('ogx_merchant_offers')) || []

// Feature: OTP/2FA System
let otpSettings = JSON.parse(localStorage.getItem('ogx_otp_settings')) || {
  enabled: true,
  method: 'SMS', // SMS or Email
  otpLength: 6,

  otpTimeout: 5, // minutes
  requireForAmount: 50000, // require OTP for transfers above this
  currentOtp: null,
  otpExpiry: null
}

// Feature: Multiple Add Money Methods
const defaultFundingMethods = [
  { id: 1, type: 'card', name: 'Visa ****5432', last4: '5432', issuer: 'Visa', balance: 500000, fees: 2.5, status: 'Active' },
  { id: 2, type: 'bank_transfer', name: 'Bank Transfer', fees: 0, status: 'Active', processTime: 'Instant' }
]
const savedFundingMethods = JSON.parse(localStorage.getItem('ogx_funding_methods') || 'null')
let fundingMethods = Array.isArray(savedFundingMethods)
  ? savedFundingMethods.filter(method => method.type === 'card' || method.type === 'bank_transfer')
  : defaultFundingMethods
if (!fundingMethods.length) fundingMethods = defaultFundingMethods

// Feature: QR Code Payments
let qrCodes = JSON.parse(localStorage.getItem('ogx_qr_codes')) || []

// Feature: Virtual Cards
let virtualCards = JSON.parse(localStorage.getItem('ogx_virtual_cards')) || []
let cardIsSetup = localStorage.getItem('ogx_card_setup') === 'true'

// Feature: Advanced Budget Planner
let budgets = JSON.parse(localStorage.getItem('ogx_budgets')) || []

// Feature: Spending Trends
let spendingTrends = JSON.parse(localStorage.getItem('ogx_spending_trends')) || {
  daily: [8500, 12000, 10500, 9800, 14200, 11000, 13500],
  weekly: [62000, 75000, 68000, 82000, 71000],
  monthly: [245000, 280000, 265000, 312000, 298000, 245000, 265000, 280000, 298000, 312000, 285000, 275000],
  topCategories: { 'Food': 45000, 'Transport': 15000, 'Shopping': 28000, 'Bills': 32000, 'Other': 18500 }
}

// Feature: Transaction Categories
let transactionCategories = [
  { id: 1, name: 'Food & Dining', icon: '🍔', color: '#FF6B6B' },
  { id: 2, name: 'Transport', icon: '🚗', color: '#4ECDC4' },
  { id: 3, name: 'Shopping', icon: '🛍️', color: '#FFE66D' },
  { id: 4, name: 'Entertainment', icon: '🎬', color: '#95E1D3' },
  { id: 5, name: 'Bills & Utilities', icon: '💡', color: '#FF8B94' },
  { id: 6, name: 'Health & Fitness', icon: '🏥', color: '#A8D8EA' },
  { id: 7, name: 'Education', icon: '📚', color: '#AA96DA' },
  { id: 8, name: 'Other', icon: '📌', color: '#FCBAD3' }
]

// Feature: Biometric Login
let biometricSettings = JSON.parse(localStorage.getItem('ogx_biometric_settings')) || {
  enabled: false,
  type: 'fingerprint', // fingerprint, faceId
  isSetup: false,
  lastUsed: null
}

// Feature: Transaction Receipts
let transactionReceipts = JSON.parse(localStorage.getItem('ogx_transaction_receipts')) || []

// Feature: Enhanced Device Management
let trustedDevicesEnhanced = JSON.parse(localStorage.getItem('ogx_trusted_devices_enhanced')) || []

// Feature: Card Security Settings
let cardSecuritySettings = JSON.parse(localStorage.getItem('ogx_card_security_settings')) || {
  pinSet: true,
  cvvDisplay: false,
  onlinePayments: true,
  contactlessPayments: true,
  internationalPayments: false,
  dailyLimit: 500000,
  monthlyLimit: 2000000,
  spendingAlerts: true
}

function saveBalance() {
  localStorage.setItem('ogx_balance', String(balance))
}

function saveTransactions() {
  localStorage.setItem('ogx_transactions', JSON.stringify(transactions))
}

function saveGoals() {
  localStorage.setItem('ogx_goals', JSON.stringify(goals))
}

function saveNotifications() {
  localStorage.setItem(getNotificationsStorageKey(), JSON.stringify(notifications))
}

function saveRecurringTransfers() {
  localStorage.setItem('ogx_recurring_transfers', JSON.stringify(recurringTransfers))
}

function formatMoney(value) {
  return `₦${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`
}

function saveUser() {
  localStorage.setItem('ogx_user', JSON.stringify(currentUser))
}

function applyPendingProfileUpdate() {
  const pending = JSON.parse(localStorage.getItem('ogx_pending_profile_update') || 'null')
  if (!pending || Date.now() < new Date(pending.availableAt).getTime()) return pending
  currentUser = { ...currentUser, ...pending.changes }
  saveUser()
  localStorage.removeItem('ogx_pending_profile_update')
  return null
}

function saveCashback() {
  localStorage.setItem('ogx_cashback', String(cashbackBalance))
}

function saveBalanceVisibility() {
  localStorage.setItem('ogx_balance_hidden', String(isBalanceHidden))
}

function saveSecuritySettings() {
  localStorage.setItem('ogx_security_settings', JSON.stringify(securitySettings))
}

function saveAccountActivity() {
  localStorage.setItem('ogx_account_activity', JSON.stringify(accountActivity))
}

function saveTrustedDevices() {
  localStorage.setItem('ogx_trusted_devices', JSON.stringify(trustedDevices))
}

// Save functions for new features
function saveSpendingAnalytics() {
  localStorage.setItem('ogx_spending_analytics', JSON.stringify(spendingAnalytics))
}

function saveBillReminders() {
  localStorage.setItem('ogx_bill_reminders', JSON.stringify(billReminders))
}

function saveReferralData() {
  localStorage.setItem('ogx_referral_data', JSON.stringify(referralData))
}

function savePaymentLinks() {
  localStorage.setItem('ogx_payment_links', JSON.stringify(paymentLinks))
}

function saveLoanRequests() {
  localStorage.setItem('ogx_loan_requests', JSON.stringify(loanRequests))
}

function saveSubscriptions() {
  localStorage.setItem('ogx_subscriptions', JSON.stringify(subscriptions))
}

function saveCashoutMethods() {
  localStorage.setItem('ogx_cashout_methods', JSON.stringify(cashoutMethods))
}

function saveSpendingLimits() {
  localStorage.setItem('ogx_spending_limits', JSON.stringify(spendingLimits))
}

function saveAchievements() {
  localStorage.setItem('ogx_achievements', JSON.stringify(achievements))
}

function saveLoyaltyTier() {
  localStorage.setItem('ogx_loyalty_tier', JSON.stringify(loyaltyTier))
}

function saveFavorites() {
  localStorage.setItem('ogx_favorites', JSON.stringify(favorites))
}

function saveMerchantOffers() {
  localStorage.setItem('ogx_merchant_offers', JSON.stringify(merchantOffers))
}

// Save functions for new features
function saveOtpSettings() {
  localStorage.setItem('ogx_otp_settings', JSON.stringify(otpSettings))
}

function saveFundingMethods() {
  localStorage.setItem('ogx_funding_methods', JSON.stringify(fundingMethods))
}

function saveQrCodes() {
  localStorage.setItem('ogx_qr_codes', JSON.stringify(qrCodes))
}

function saveVirtualCards() {
  localStorage.setItem('ogx_virtual_cards', JSON.stringify(virtualCards))
}

function saveBudgets() {
  localStorage.setItem('ogx_budgets', JSON.stringify(budgets))
}

function saveSpendingTrends() {
  localStorage.setItem('ogx_spending_trends', JSON.stringify(spendingTrends))
}

function saveBiometricSettings() {
  localStorage.setItem('ogx_biometric_settings', JSON.stringify(biometricSettings))
}

function saveTransactionReceipts() {
  localStorage.setItem('ogx_transaction_receipts', JSON.stringify(transactionReceipts))
}

function saveTrustedDevicesEnhanced() {
  localStorage.setItem('ogx_trusted_devices_enhanced', JSON.stringify(trustedDevicesEnhanced))
}

function saveCardSecuritySettings() {
  localStorage.setItem('ogx_card_security_settings', JSON.stringify(cardSecuritySettings))
}

function saveEscrowTransactions() {
  localStorage.setItem('ogx_escrow_transactions', JSON.stringify(escrowTransactions))
}

function saveRemittanceTransfers() {
  localStorage.setItem('ogx_remittance_transfers', JSON.stringify(remittanceTransfers))
}

function saveAutoLockSettings() {
  localStorage.setItem('ogx_auto_lock_settings', JSON.stringify(autoLockSettings))
}

function saveSavingsChallenges() {
  localStorage.setItem('ogx_savings_challenges', JSON.stringify(savingsChallenges))
}

function recordAccountActivity(label, detail, status = 'Success') {
  accountActivity.unshift({
    id: Date.now(),
    label,
    detail,
    time: new Date().toLocaleString(),
    status
  })
  accountActivity = accountActivity.slice(0, 8)
  saveAccountActivity()
}

function saveThemePreference() {
  localStorage.setItem('ogx_theme', isDarkMode ? 'dark' : 'light')
}

function applyTheme() {
  document.body.classList.toggle('theme-light', !isDarkMode)
  document.body.classList.toggle('theme-dark', isDarkMode)
}

// ============ AUTO-LOCK / SESSION TIMER ============
let autoLockTimer = null

function resetAutoLockTimer() {
  clearTimeout(autoLockTimer)
  if (!autoLockSettings.enabled) return
  if (document.querySelector('.login-page') || document.querySelector('.onboarding-page')) return

  autoLockTimer = setTimeout(() => {
    if (document.querySelector('.login-page')) return
    showAutoLockScreen()
  }, autoLockSettings.timeoutMinutes * 60 * 1000)
}

// Attach global listeners to reset the auto-lock timer on interaction
document.addEventListener('click', resetAutoLockTimer, true)
document.addEventListener('keydown', resetAutoLockTimer, true)
document.addEventListener('touchstart', resetAutoLockTimer, true)
document.addEventListener('mousemove', resetAutoLockTimer, true)

function getMaskedBalanceText(value = balance) {
  return isBalanceHidden ? '••••••' : formatMoney(value)
}

function addTransaction(title, amount, type = 'debit') {
  transactions.unshift({
    title,
    amount,
    type,
    date: new Date().toLocaleString()
  })
  saveTransactions()

  const cleanedTitle = String(title || (type === 'credit' ? 'Deposit' : 'Transaction'))
  const numericAmount = Number(amount || 0)
  const lowerTitle = cleanedTitle.toLowerCase()

  let notificationTitle = 'Transaction update'
  let notificationMessage = `${cleanedTitle} • ${formatMoney(numericAmount)} was processed from your account.`
  let kind = 'security'

  if (type === 'credit') {
    if (/reward|cashback/i.test(lowerTitle)) {
      notificationTitle = 'Cashback credited'
      notificationMessage = `${cleanedTitle} • ${formatMoney(numericAmount)} was added to your wallet.`
      kind = 'reward'
    } else if (/wallet funding|bank transfer|crypto deposit|deposit/i.test(lowerTitle)) {
      notificationTitle = 'Deposit received'
      notificationMessage = `${cleanedTitle} • ${formatMoney(numericAmount)} was added to your account.`
      kind = 'payment'
    } else {
      notificationTitle = 'Deposit received'
      notificationMessage = `${cleanedTitle} • ${formatMoney(numericAmount)} was added to your account.`
      kind = 'payment'
    }
  } else {
    if (/withdrawal/i.test(lowerTitle)) {
      notificationTitle = 'Withdrawal in progress'
      notificationMessage = `${cleanedTitle} • ${formatMoney(numericAmount)} is being processed.`
      kind = 'payment'
    } else if (/transfer/i.test(lowerTitle)) {
      notificationTitle = 'Transfer sent'
      notificationMessage = `${cleanedTitle} • ${formatMoney(numericAmount)} was sent successfully.`
      kind = 'security'
    } else if (/bill payment|bill/i.test(lowerTitle)) {
      notificationTitle = 'Bill payment'
      notificationMessage = `${cleanedTitle} • ${formatMoney(numericAmount)} was paid successfully.`
      kind = 'payment'
    } else {
      notificationTitle = 'Transaction update'
      notificationMessage = `${cleanedTitle} • ${formatMoney(numericAmount)} was processed from your account.`
      kind = 'security'
    }
  }

  const notification = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    title: notificationTitle,
    message: notificationMessage,
    kind,
    time: 'Just now',
    unread: true
  }

  notifications.unshift(notification)
  saveNotifications()
}

function renderGoalCard(goal) {
  const percent = Math.min((goal.saved / goal.target) * 100, 100)
  return `
    <div class="goal-card" data-goal-id="${goal.id}">
      <div class="goal-topline">
        <span class="dot" style="background:${goal.color};"></span>
        <strong>${goal.name}</strong>
        <span>${Math.round(percent)}%</span>
      </div>
      <div class="goal-meta">
        <span>${formatMoney(goal.saved)}</span>
        <span>${formatMoney(goal.target)}</span>
      </div>
      <div class="progress-bar">
        <div class="progress-fill" style="width:${percent}%; background:${goal.color};"></div>
      </div>
      <button class="goal-action" data-goal-id="${goal.id}">Add ₦10,000</button>
    </div>
  `
}

function showLogin() {
  app.innerHTML = `
    <div class="mobile-app login-page">
      <div class="login-card premium-shell">
        <div class="brand-badge"><span class="ogx">OGX</span><span class="pay">pay</span></div>
        <div class="login-hero">
          <span class="eyebrow">Built for smarter money</span>
          <h1>Move, save, and grow with confidence.</h1>
          <p>Crypto + VTU + secure wallet management in one premium experience.</p>
        </div>
        <div class="hero-trust">
          <span>🔒 Secure</span>
          <span>⚡ Fast</span>
          <span>📈 Smart</span>
        </div>
        
        <div style="margin:20px 0;">
          <button id="signupBtn" class="primary-btn"><span aria-hidden="true">→</span> Sign Up</button>
        </div>
        
        <button id="signInBtn" class="outline-btn" style="width:100%;margin-top:8px;background:rgba(255,255,255,0.02);"><span aria-hidden="true">→</span> Login</button>
      </div>
    </div>
  `
  
  document.getElementById('signInBtn').onclick = () => {
    showEmailLogin()
  }
  
  document.getElementById('signupBtn').onclick = showSignUp
}

function showEmailLogin() {
  app.innerHTML = `
    <div class="mobile-app login-page">
      <div class="login-card premium-shell">
        <div class="page-header" style="margin-bottom:20px;">
          <button id="backBtn" class="back-circle">←</button>
          <h2>Login</h2>
        </div>
        
        <div class="onboarding-card premium-shell" style="margin-top:0;">
          <p class="eyebrow">Use your credentials</p>
          <h3>Login with phone number or email</h3>
          
          <input id="loginIdentifier" class="input" type="text" placeholder="Phone number or email" value="${localStorage.getItem('ogx_login_identifier') || ''}" autocomplete="username" />
          ${passwordInput('loginPassword', 'Password')}
          
          <div class="security-row" style="padding:12px;margin:16px 0;">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input id="rememberDevice" type="checkbox" style="cursor:pointer;" />
              <small style="color:#a7b3c4;">Remember this device</small>
            </label>
          </div>
          
          <button id="emailLoginBtn" class="primary-btn">Login</button>
          
          <div style="text-align:center;margin:12px 0;">
            <button id="forgotPasswordBtn" class="text-btn" style="color:#56d5ff;font-size:12px;">Forgot password?</button>
          </div>
        </div>
      </div>
    </div>
  `
  
  document.getElementById('backBtn').onclick = showLogin
  
  document.getElementById('emailLoginBtn').onclick = async () => {
    const identifier = document.getElementById('loginIdentifier').value.trim()
    const password = document.getElementById('loginPassword').value
    const rememberDevice = document.getElementById('rememberDevice').checked

    if (!identifier || !password) {
      alert('Please enter your phone number or email and password ❌')
      return
    }

    const button = document.getElementById('emailLoginBtn')
    button.disabled = true
    button.textContent = 'Signing in...'
    try {
      localStorage.setItem('ogx_login_identifier', identifier)
      const data = await authRequest('login', { identifier, password })
      if (rememberDevice) {
        localStorage.setItem('ogx_remember_device', 'true')
        localStorage.setItem('ogx_device_trusted_at', new Date().toISOString())
      }
      recordAccountActivity('User signed in', 'Email/password verification successful', 'Success')
      startAuthenticatedSession(data)
    } catch (error) {
      alert(`${error.message} ❌`)
      button.disabled = false
      button.textContent = 'Login'
    }
  }
  
  document.getElementById('forgotPasswordBtn').onclick = () => {
    alert('Password reset feature coming soon!\n\nContact support or use PIN recovery.')
  }
}

function showLoginPIN() {
  // Track login attempts in session
  let loginAttempts = parseInt(sessionStorage.getItem('ogx_login_attempts') || '0')
  const maxAttempts = 3
  const isLocked = loginAttempts >= maxAttempts
  
  app.innerHTML = `
    <div class="mobile-app login-page">
      <div class="login-card premium-shell">
        <div class="brand-badge"><span class="ogx">OGX</span><span class="pay">pay</span></div>
        <div class="login-hero">
          <span class="eyebrow">Welcome back</span>
          <h1>Login to Your Account</h1>
        </div>
        
        ${isLocked ? `
          <div style="background:rgba(255,138,138,0.1);border:1px solid rgba(255,138,138,0.3);padding:12px;border-radius:12px;margin:20px 0;text-align:center;">
            <p style="color:#ff8a8a;font-weight:600;margin:0;">🔒 Account Locked</p>
            <small style="color:#a7b3c4;display:block;margin-top:6px;">Too many failed attempts. Please use PIN recovery or try again later.</small>
          </div>
        ` : ''}
        
        ${loginAttempts > 0 && loginAttempts < maxAttempts ? `
          <div style="background:rgba(248,166,87,0.1);border:1px solid rgba(248,166,87,0.3);padding:12px;border-radius:12px;margin:20px 0;">
            <small style="color:#f8a657;">⚠️ ${maxAttempts - loginAttempts} attempt(s) remaining</small>
          </div>
        ` : ''}
        
        <div class="exchange-panel" style="margin-top:20px;">
          <label class="field-label">Enter PIN</label>
          ${passwordInput('pinInput', '••••', `maxlength="4" ${isLocked ? 'disabled' : ''}`)}
        </div>
        
        <div class="security-row" style="padding:12px;margin:16px 0;">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input id="rememberMe" type="checkbox" style="cursor:pointer;" />
            <small style="color:#a7b3c4;">Remember this device</small>
          </label>
        </div>
        
        <button id="verifyPINBtn" class="primary-btn" ${isLocked ? 'disabled' : ''} style="${isLocked ? 'opacity:0.5;cursor:not-allowed;' : ''}">Login</button>
        
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0;">
          <button id="biometricBtn" class="outline-btn" style="font-size:24px;padding:12px;"> 👆 Biometric</button>
          <button id="forgotPINBtn" class="outline-btn" style="font-size:12px;">🔑 Forgot PIN?</button>
        </div>
        
        <button id="backBtn" class="outline-btn" style="margin-top:8px;width:100%;background:rgba(255,255,255,0.02);">Back</button>
      </div>
    </div>
  `
  
  document.getElementById('verifyPINBtn').onclick = () => {
    if (isLocked) return
    
    const pinInput = document.getElementById('pinInput').value.trim()
    const savedPin = localStorage.getItem('ogx_pin')
    const rememberMe = document.getElementById('rememberMe').checked
    
    if (!pinInput) {
      alert('Please enter your PIN ❌')
      return
    }
    
    if (pinInput !== savedPin) {
      loginAttempts++
      sessionStorage.setItem('ogx_login_attempts', loginAttempts)
      
      if (loginAttempts >= maxAttempts) {
        alert('❌ Account locked! Too many failed attempts.\n\nUse PIN recovery or try again after 30 minutes.')
        showLoginPIN()
      } else {
        alert(`Incorrect PIN ❌\n${maxAttempts - loginAttempts} attempt(s) remaining`)
        document.getElementById('pinInput').value = ''
        showLoginPIN()
      }
      return
    }
    
    // Successful login
    sessionStorage.removeItem('ogx_login_attempts')
    
    if (rememberMe) {
      localStorage.setItem('ogx_remember_device', 'true')
      localStorage.setItem('ogx_device_trusted_at', new Date().toISOString())
    }
    
    recordAccountActivity('User signed in', 'PIN verification successful', 'Success')
    showDashboard()
  }
  
  document.getElementById('biometricBtn').onclick = () => {
    const bioEnabled = localStorage.getItem('ogx_biometric_enabled')
    if (!bioEnabled) {
      alert('Biometric login not set up.\n\nGo to Settings → Biometric to enable.')
      return
    }
    alert('🔍 Scanning biometric...\n\nSimulated biometric authentication')
    showDashboard()
  }
  
  document.getElementById('forgotPINBtn').onclick = () => {
    showPINRecovery()
  }
  
  document.getElementById('backBtn').onclick = showLogin
}

function showPINRecovery() {
  const recoveryStep = sessionStorage.getItem('ogx_recovery_step') || '1'
  
  if (recoveryStep === '1') {
    app.innerHTML = `
      <div class="mobile-app login-page">
        <div class="login-card premium-shell">
          <div class="page-header" style="margin-bottom:20px;">
            <button id="backBtn" class="back-circle">←</button>
            <h2>Recover PIN</h2>
          </div>
          
          <div class="onboarding-card premium-shell" style="margin-top:0;">
            <p class="eyebrow">Reset your PIN</p>
            <h3>Verify your identity</h3>
            
            <p style="color:#a7b3c4;margin:16px 0;font-size:14px;">We'll send a verification code to your registered email address.</p>
            
            <input id="recoveryEmail" class="input" type="email" placeholder="Enter your email" />
            
            <button id="sendCodeBtn" class="primary-btn">Send Verification Code</button>
          </div>
        </div>
      </div>
    `
    
    document.getElementById('backBtn').onclick = showLoginPIN
    
    document.getElementById('sendCodeBtn').onclick = () => {
      const email = document.getElementById('recoveryEmail').value.trim()
      const savedEmail = localStorage.getItem('ogx_signup_email') || JSON.parse(localStorage.getItem('ogx_user') || '{}').email
      
      if (!email) {
        alert('Please enter your email ❌')
        return
      }
      
      if (email !== savedEmail) {
        alert('Email does not match our records ❌')
        return
      }
      
      // Simulate sending code
      const verificationCode = Math.floor(100000 + Math.random() * 900000).toString()
      sessionStorage.setItem('ogx_recovery_code', verificationCode)
      sessionStorage.setItem('ogx_recovery_step', '2')
      
      alert(`✅ Verification code sent to ${email}\n\nCode: ${verificationCode}`)
      showPINRecovery()
    }
  } else if (recoveryStep === '2') {
    app.innerHTML = `
      <div class="mobile-app login-page">
        <div class="login-card premium-shell">
          <div class="page-header" style="margin-bottom:20px;">
            <button id="backBtn" class="back-circle">←</button>
            <h2>Verify Code</h2>
          </div>
          
          <div class="onboarding-card premium-shell" style="margin-top:0;">
            <p class="eyebrow">Check your email</p>
            <h3>Enter the verification code</h3>
            
            <p style="color:#a7b3c4;margin:16px 0;font-size:14px;">We sent a 6-digit code to your email address.</p>
            
            <input id="verificationCode" class="input" type="text" placeholder="000000" maxlength="6" />
            
            <button id="verifyCodeBtn" class="primary-btn">Verify Code</button>
          </div>
        </div>
      </div>
    `
    
    document.getElementById('backBtn').onclick = () => {
      sessionStorage.removeItem('ogx_recovery_step')
      sessionStorage.removeItem('ogx_recovery_code')
      showLoginPIN()
    }
    
    document.getElementById('verifyCodeBtn').onclick = () => {
      const code = document.getElementById('verificationCode').value.trim()
      const savedCode = sessionStorage.getItem('ogx_recovery_code')
      
      if (!code) {
        alert('Please enter the verification code ❌')
        return
      }
      
      if (code !== savedCode) {
        alert('Invalid verification code ❌')
        return
      }
      
      sessionStorage.setItem('ogx_recovery_step', '3')
      showPINRecovery()
    }
  } else if (recoveryStep === '3') {
    app.innerHTML = `
      <div class="mobile-app login-page">
        <div class="login-card premium-shell">
          <div class="page-header" style="margin-bottom:20px;">
            <button id="backBtn" class="back-circle">←</button>
            <h2>Create New PIN</h2>
          </div>
          
          <div class="onboarding-card premium-shell" style="margin-top:0;">
            <p class="eyebrow">Update your security</p>
            <h3>Set a new 4-digit PIN</h3>
            
            ${passwordInput('newPin', 'New PIN', 'maxlength="4"')}
            ${passwordInput('confirmPin', 'Confirm PIN', 'maxlength="4"')}
            
            <button id="resetPINBtn" class="primary-btn">Set New PIN</button>
          </div>
        </div>
      </div>
    `
    
    document.getElementById('backBtn').onclick = showLoginPIN
    
    document.getElementById('resetPINBtn').onclick = () => {
      const newPin = document.getElementById('newPin').value.trim()
      const confirmPin = document.getElementById('confirmPin').value.trim()
      
      if (!newPin || !confirmPin) {
        alert('Please fill in all fields ❌')
        return
      }
      
      if (newPin.length !== 4 || confirmPin.length !== 4) {
        alert('PIN must be 4 digits ❌')
        return
      }
      
      if (newPin !== confirmPin) {
        alert('PINs do not match ❌')
        return
      }
      
      // Save new PIN
      localStorage.setItem('ogx_pin', newPin)
      sessionStorage.removeItem('ogx_recovery_step')
      sessionStorage.removeItem('ogx_recovery_code')
      
      alert('✅ Your PIN has been reset successfully!\n\nPlease sign in with your new PIN.')
      showLoginPIN()
    }
  }
}

function showSignUp() {
  app.innerHTML = `
    <div class="mobile-app login-page">
      <div class="login-card premium-shell">
        <div class="page-header" style="margin-bottom:20px;">
          <button id="backBtn" class="back-circle">←</button>
          <h2>Create Account</h2>
        </div>
        
        <div class="onboarding-card premium-shell" style="margin-top:0;">
          <p class="eyebrow">Join OGXpay today</p>
          <h3>Sign up for your wallet</h3>
          
          <input id="signupUsername" class="input" type="text" placeholder="Username" autocomplete="username" />
          <input id="signupFirstName" class="input" type="text" placeholder="First name" autocomplete="given-name" />
          <input id="signupMiddleName" class="input" type="text" placeholder="Middle name" autocomplete="additional-name" />
          <input id="signupLastName" class="input" type="text" placeholder="Last name" autocomplete="family-name" />
          <input id="signupPhone" class="input" type="tel" placeholder="Phone number" autocomplete="tel" />
          <input id="signupEmail" class="input" type="email" placeholder="Email address" autocomplete="email" />
          ${passwordInput('signupPassword', 'Password (min 6 chars)')}
          ${passwordInput('confirmPassword', 'Confirm password')}
          ${passwordInput('signupPin', 'Create 4-digit PIN', 'inputmode="numeric" maxlength="4"')}
          
          <div class="security-row" style="padding:12px;background:rgba(255,255,255,0.04);border-radius:8px;margin:12px 0;align-items:flex-start;">
            <input id="termsCheckbox" type="checkbox" style="margin-top:4px;cursor:pointer;" />
            <small style="color:#a7b3c4;flex:1;margin-left:8px;">I agree to the Terms of Service and Privacy Policy</small>
          </div>
          
          <button id="proceedSignupBtn" class="primary-btn">Continue to Profile</button>
        </div>
      </div>
    </div>
  `
  
  document.getElementById('backBtn').onclick = showLogin
  
  document.getElementById('proceedSignupBtn').onclick = async () => {
    const username = document.getElementById('signupUsername').value.trim()
    const firstName = document.getElementById('signupFirstName').value.trim()
    const middleName = document.getElementById('signupMiddleName').value.trim()
    const lastName = document.getElementById('signupLastName').value.trim()
    const phone = document.getElementById('signupPhone').value.trim()
    const email = document.getElementById('signupEmail').value.trim()
    const password = document.getElementById('signupPassword').value
    const confirmPassword = document.getElementById('confirmPassword').value
    const pin = document.getElementById('signupPin').value.trim()
    const termsAccepted = document.getElementById('termsCheckbox').checked
    
    // Validation
    if (!username || !firstName || !middleName || !lastName || !phone || !email || !password || !pin) {
      alert('Please fill in all fields ❌')
      return
    }
    
    if (!email.includes('@')) {
      alert('Invalid email address ❌')
      return
    }
    
    if (password.length < 6) {
      alert('Password must be at least 6 characters ❌')
      return
    }
    
    if (password !== confirmPassword) {
      alert('Passwords do not match ❌')
      return
    }

    if (!/^\d{4}$/.test(pin)) {
      alert('PIN must be exactly 4 digits ❌')
      return
    }
    
    if (!termsAccepted) {
      alert('Please accept the terms and conditions ❌')
      return
    }
    
    const button = document.getElementById('proceedSignupBtn')
    button.disabled = true
    button.textContent = 'Creating account...'
    try {
      const data = await authRequest('register', { username, fullName: `${firstName} ${middleName} ${lastName}`, phone, email, password, pin })
      recordAccountActivity('Account created', 'Email and PIN security configured', 'Success')
      clearNewAccountDemoState()
      startAuthenticatedSession(data)
    } catch (error) {
      alert(`${error.message} ❌`)
      button.disabled = false
      button.textContent = 'Create Account'
    }
  }
}

function showOnboarding() {
  const signupEmail = localStorage.getItem('ogx_signup_email')
  const isNewSignup = !!signupEmail
  
  app.innerHTML = `
    <div class="mobile-app onboarding-page">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>${isNewSignup ? 'Complete Profile' : 'Welcome'}</h2>
      </div>
      <div class="onboarding-card premium-shell">
        <div class="brand-badge small"><span class="ogx">OGX</span><span class="pay">pay</span></div>
        <p class="eyebrow">${isNewSignup ? 'Set up your profile' : 'Create your account'}</p>
        <h3>${isNewSignup ? 'Tell us about yourself' : 'Set up your premium profile'}</h3>
        <input id="fullName" class="input" placeholder="Full name" value="${currentUser.fullName || ''}" />
        <input id="email" class="input" type="email" placeholder="Email address" value="${signupEmail || currentUser.email || ''}" ${isNewSignup ? 'disabled' : ''} />
        <input id="phone" class="input" placeholder="Phone number" value="${currentUser.phone || ''}" />
        ${passwordInput('pin', 'Create 4-digit PIN', 'maxlength="4"')}
        <button id="createAccountBtn" class="primary-btn">Create Account</button>
      </div>
    </div>
  `

  document.getElementById('backBtn').onclick = () => {
    if (isNewSignup) {
      localStorage.removeItem('ogx_signup_email')
      localStorage.removeItem('ogx_signup_password')
      showSignUp()
    } else {
      showLogin()
    }
  }
  
  document.getElementById('createAccountBtn').onclick = () => {
    const fullName = document.getElementById('fullName').value.trim()
    const email = document.getElementById('email').value.trim()
    const phone = document.getElementById('phone').value.trim()
    const pin = document.getElementById('pin').value.trim()

    if (!fullName || !email || !phone || !pin) {
      alert('Please fill in all fields ❌')
      return
    }

    if (pin.length !== 4 || Number.isNaN(Number(pin))) {
      alert('PIN must be 4 digits only ❌')
      return
    }

    currentUser = { fullName, email, phone }
    saveUser()
    localStorage.setItem('ogx_onboarding', 'true')
    localStorage.setItem('ogx_pin', pin)
    
    // Clear signup data after account creation
    localStorage.removeItem('ogx_signup_email')
    localStorage.removeItem('ogx_signup_password')
    
    showDashboard()
  }
}

function showServicesPage() {
  const availableServices = serviceCards.filter(card => !hiddenServiceLabels.has(card.label))

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Services</h2>
      </div>
      <div class="grid">
        ${availableServices.map(card => `
          <div class="card service-card" id="${card.id}" data-target="${card.target}">${card.icon}<br>${card.label}</div>
        `).join('')}
      </div>
      <div class="bottom-nav">
        <button id="homeBtn" class="nav-btn"><span class="nav-icon">🏠</span><span>Home</span></button>
        <button id="servicesNavBtn" class="nav-btn active"><span class="nav-icon">🧰</span><span>Services</span></button>
        <button id="profileNavBtn" class="nav-btn"><span class="nav-icon">👤</span><span>Profile</span></button>
      </div>
    </div>
  `

  bindServiceCards()
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('homeBtn').onclick = showDashboard
  document.getElementById('servicesNavBtn').onclick = showServicesPage
  document.getElementById('profileNavBtn').onclick = showProfile
}

function showDashboard() {
  const recentTransactions = transactions.slice(0, 3).map(tx => `
    <div class="tx-item">
      <div>
        <strong>${tx.title}</strong>
        <small>${tx.date}</small>
      </div>
      <span class="${tx.type === 'credit' ? 'tx-plus' : 'tx-minus'}">
        ${tx.type === 'credit' ? '+' : '-'}${formatMoney(tx.amount)}
      </span>
    </div>
  `).join('')

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const greetingName = currentUser.username || currentUser.fullName || 'There'
  const unreadNotificationCount = notifications.filter(item => item.unread).length

  app.innerHTML = `
    <div class="mobile-app ogx-home">
      <div class="topbar">
        <div class="topbar-left">
          <div class="logo">
            <span class="ogx">OGX</span><span class="pay">pay</span>
          </div>
          <div class="greeting-text">
            <small>${greeting},</small>
            <strong>${greetingName} 👋</strong>
          </div>
        </div>
        <div class="top-icons">
          <button id="notificationsBtn" class="icon-btn" aria-label="Notifications">
            🔔
            ${unreadNotificationCount > 0 ? `<span class="notif-badge">${unreadNotificationCount}</span>` : ''}
          </button>
          <button id="supportTopBtn" class="icon-btn" aria-label="Support">💬</button>
        </div>
      </div>

      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>Total Balance</span>
          <button id="toggleBalanceBtn" class="icon-btn" aria-label="Toggle balance visibility" style="width:32px;height:32px;font-size:16px;">${isBalanceHidden ? '🙈' : '👁️'}</button>
        </div>
        <h1>${getMaskedBalanceText()}</h1>
        <p>Naira Wallet</p>
        <div class="actions">
          <button id="addMoneyBtn" class="primary-btn">💳 Add Money</button>
          <button id="transferBtn" class="primary-btn">💸 Transfer</button>
          <button id="depositCryptoCard" class="outline-btn">₿ Deposit</button>
        </div>
      </div>

      <div class="section-title">
        <h2>Recent Transactions</h2>
        <button class="text-btn" id="txViewBtn">See all</button>
      </div>
      <div class="tx-list">
        ${recentTransactions}
      </div>

      <div class="bottom-nav">
        <button id="homeBtn" class="nav-btn active"><span class="nav-icon">🏠</span><span>Home</span></button>
        <button id="servicesNavBtn" class="nav-btn"><span class="nav-icon">🧰</span><span>Services</span></button>
        <button id="scanNavBtn" class="scan-btn" aria-label="Scan QR code">📷</button>
        <button id="cardsNavBtn" class="nav-btn"><span class="nav-icon">💳</span><span>Debit Card</span></button>
        <button id="profileNavBtn" class="nav-btn"><span class="nav-icon">👤</span><span>Profile</span></button>
      </div>
    </div>
  `

  document.getElementById('addMoneyBtn').onclick = showAddMoneyEnhanced
  document.getElementById('transferBtn').onclick = showTransfer

  document.getElementById('depositCryptoCard').onclick = showCryptoDeposit
  document.getElementById('scanNavBtn').onclick = showScan

  bindServiceCards()

  document.getElementById('txViewBtn').onclick = showTransactions
  document.getElementById('homeBtn').onclick = showDashboard
  document.getElementById('servicesNavBtn').onclick = () => {
    showServicesPage()
  }
  document.getElementById('cardsNavBtn').onclick = showDebitCardManagement
  document.getElementById('profileNavBtn').onclick = showProfile
  document.getElementById('notificationsBtn').onclick = () => {
    notifications = notifications.map(item => ({ ...item, unread: false }))
    saveNotifications()
    showNotifications()
  }
  document.getElementById('supportTopBtn').onclick = showSupportCenter
  document.getElementById('toggleBalanceBtn').onclick = () => {
    isBalanceHidden = !isBalanceHidden
    saveBalanceVisibility()
    showDashboard()
  }

  document.querySelectorAll('.goal-action').forEach(button => {
    button.onclick = event => {
      const goalId = event.currentTarget.dataset.goalId
      const goal = goals.find(item => item.id === goalId)
      if (!goal) return
      goal.saved = Math.min(goal.saved + 10000, goal.target)
      saveGoals()
      showDashboard()
    }
  })
}

function showAddMoney() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Add Money</h2>
      </div>

      <div class="wallet-card premium wallet-detail">
        <div class="wallet-top">
          <span>Funding source</span>
          <span class="status">Secure</span>
        </div>
        <div class="amount-box">
          <small>Amount</small>
          <h3>${formatMoney(0)}</h3>
        </div>
      </div>

      <div class="exchange-panel">
        <label class="field-label">Payment method</label>
        <select id="fundingMethod" class="input currency-select">
          <option value="Bank transfer">Bank transfer</option>
          <option value="Debit card">Debit card</option>
          <option value="USSD">USSD</option>
          <option value="Wallet transfer">Wallet transfer</option>
        </select>

        <label class="field-label">Amount to add</label>
        <input id="addMoneyAmount" class="input" type="number" min="1000" step="1000" value="10000" placeholder="Enter amount" />
      </div>

      <button id="confirmAddMoneyBtn" class="primary-btn" style="margin-top:20px">Continue</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  const amountInput = document.getElementById('addMoneyAmount')
  const amountBox = document.querySelector('.amount-box h3')
  const syncPreview = () => {
    const value = Number(amountInput.value) || 0
    amountBox.textContent = formatMoney(value)
  }

  amountInput.oninput = syncPreview
  syncPreview()

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('confirmAddMoneyBtn').onclick = () => {
    const amount = Number(amountInput.value)
    const method = document.getElementById('fundingMethod').value

    if (!amount || amount <= 0) return alert('Enter a valid amount ❌')

    balance += amount
    saveBalance()
    addTransaction(`Wallet Funding via ${method}`, amount, 'credit')
    alert(`${formatMoney(amount)} added via ${method} 💚`)
    showDashboard()
  }
}

function showCryptoDeposit() {
  const rates = {
    BTC: 87450000,
    ETH: 4850000,
    USDT: 1560
  }
  const nairaPerUsd = 1500
  const wallets = {
    BTC: { name: 'Bitcoin wallet', network: 'Bitcoin network', address: '17RpUtPHvn5g9jfqD1xnRtsVQtrSbi6VXM' },
    ETH: { name: 'Ethereum wallet', network: 'Ethereum (ERC-20)', address: '0xb7d358aa41c49818f198051898dc05134587bffa' },
    USDT: { name: 'USDT wallet', network: 'TRON (TRC20)', address: 'TV45L3nNjXHoth5FAkTHeV1naztUD51Esg' }
  }

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Deposit Crypto</h2>
      </div>

      <div class="wallet-card premium wallet-detail">
        <div class="wallet-top">
          <span>Estimated value</span>
          <span class="status">Live</span>
        </div>
        <div class="amount-box">
          <small>Preview</small>
          <h3>${formatMoney(0)}</h3>
          <span id="cryptoUsdPreview">$0.00 USD</span>
        </div>
      </div>

      <div class="exchange-panel">
        <label class="field-label">Coin</label>
        <select id="cryptoCoin" class="input currency-select">
          <option value="BTC">Bitcoin (BTC)</option>
          <option value="ETH">Ethereum (ETH)</option>
          <option value="USDT">Tether (USDT)</option>
        </select>

        <div class="crypto-wallet-box">
          <div class="crypto-wallet-heading">
            <span>Deposit wallet</span>
            <span id="cryptoNetwork" class="status">Bitcoin network</span>
          </div>
          <img id="cryptoWalletQr" class="crypto-wallet-qr" alt="Bitcoin wallet QR code" />
          <div class="crypto-wallet-address">
            <span id="cryptoWalletAddress">17RpUtPHvn5g9jfqD1xnRtsVQtrSbi6VXM</span>
            <button id="copyCryptoWalletBtn" class="icon-btn" type="button" aria-label="Copy deposit wallet">📋</button>
          </div>
          <small>Send only this coin to this wallet address.</small>
        </div>

        <label class="field-label">Amount</label>
        <input id="cryptoAmount" class="input" type="number" min="0.0001" step="0.0001" value="0.01" placeholder="Enter amount" />
      </div>

      <button id="confirmCryptoBtn" class="primary-btn" style="margin-top:20px">Confirm Deposit</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  const amountInput = document.getElementById('cryptoAmount')
  const coinSelect = document.getElementById('cryptoCoin')
  const amountBox = document.querySelector('.amount-box h3')
  const cryptoUsdPreview = document.getElementById('cryptoUsdPreview')
  const cryptoNetwork = document.getElementById('cryptoNetwork')
  const cryptoWalletAddress = document.getElementById('cryptoWalletAddress')
  const cryptoWalletQr = document.getElementById('cryptoWalletQr')
  const copyCryptoWalletBtn = document.getElementById('copyCryptoWalletBtn')

  const syncWallet = () => {
    const wallet = wallets[coinSelect.value]
    cryptoNetwork.textContent = wallet.network
    cryptoWalletAddress.textContent = wallet.address
    cryptoWalletQr.src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(wallet.address)}`
    cryptoWalletQr.alt = `${wallet.name} QR code`
  }

  const syncPreview = () => {
    const amount = Number(amountInput.value) || 0
    const coin = coinSelect.value
    const estimate = amount * (rates[coin] || 1)
    amountBox.textContent = formatMoney(estimate)
    cryptoUsdPreview.textContent = `$${(estimate / nairaPerUsd).toFixed(2)} USD`
  }

  amountInput.oninput = syncPreview
  coinSelect.onchange = () => {
    syncWallet()
    syncPreview()
  }
  copyCryptoWalletBtn.onclick = async () => {
    await navigator.clipboard.writeText(wallets[coinSelect.value].address)
    copyCryptoWalletBtn.textContent = '✓'
    setTimeout(() => { copyCryptoWalletBtn.textContent = '📋' }, 1200)
  }
  syncWallet()
  syncPreview()

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('confirmCryptoBtn').onclick = () => {
    const amount = Number(amountInput.value)
    const coin = coinSelect.value
    const estimate = amount * (rates[coin] || 1)

    if (!amount || amount <= 0) return alert('Enter a valid crypto amount ❌')

    balance += estimate
    saveBalance()
    addTransaction(`Crypto Deposit: ${coin}`, estimate, 'credit')
    alert(`${coin} deposit confirmed ✅\n${formatMoney(estimate)} added to your wallet`)
    showDashboard()
  }
}

function showWithdraw() {
  const withdrawFeePercent = 0.5 // 0.5% fee for bank transfers
  
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Withdraw Funds</h2>
      </div>

      <div class="wallet-card premium wallet-detail">
        <div class="wallet-top">
          <span>Available Balance</span>
          <span class="status">${formatMoney(balance)}</span>
        </div>
        <div class="amount-box">
          <small>Withdrawal Amount</small>
          <h3 id="amountPreview">${formatMoney(0)}</h3>
        </div>
      </div>

      <div class="exchange-panel">
        <label class="field-label">Withdraw to *</label>
        <select id="withdrawMethod" class="input currency-select">
          <option value="">Select destination</option>
          <option value="bank">Bank Account</option>
          <option value="card">Debit Card</option>
        </select>
        
        <div id="bankAccountContainer" style="display:none;">
          <label class="field-label" style="margin-top:12px;">Select Bank Account *</label>
          <div id="bankAccountsList" style="margin-bottom:12px;">
            ${cashoutMethods.length > 0 ? `
              <select id="selectedBankAccount" class="input currency-select">
                <option value="">Choose account</option>
                ${cashoutMethods.map((method, idx) => `
                  <option value="${idx}">${method.bank} • ${method.account.slice(-4)} (${method.accountType})</option>
                `).join('')}
              </select>
            ` : `
              <p style="color:#a7b3c4;padding:12px;text-align:center;background:rgba(255,255,255,0.04);border-radius:12px;margin-bottom:12px;">
                No bank accounts added yet
              </p>
              <button id="addBankQuickBtn" type="button" class="primary-btn" style="margin-bottom:12px;">+ Add Bank Account</button>
            `}
          </div>
          <div id="bankDetails" style="background:rgba(24,224,111,0.08);padding:12px;border-radius:12px;display:none;margin-bottom:12px;">
            <small style="color:#a7b3c4;">Bank: <strong id="detailBank"></strong></small><br/>
            <small style="color:#a7b3c4;">Account: <strong id="detailAccount"></strong></small><br/>
            <small style="color:#a7b3c4;">Holder: <strong id="detailHolder"></strong></small>
          </div>
        </div>

        <label class="field-label" style="margin-top:12px;">Amount to withdraw *</label>
        <input id="withdrawAmount" class="input" type="number" min="1000" step="500" value="5000" placeholder="Min ₦1,000" />
        
        <div id="feeInfo" style="background:rgba(255,138,138,0.08);padding:12px;border-radius:12px;margin-top:12px;display:none;">
          <small style="color:#a7b3c4;">Withdrawal Fee (${withdrawFeePercent}%): <strong style="color:#ff8a8a;" id="feeAmount">₦0.00</strong></small><br/>
          <small style="color:#a7b3c4;">You'll receive: <strong id="netAmount">₦0.00</strong></small>
        </div>
      </div>

      <button id="confirmWithdrawBtn" class="primary-btn" style="margin-top:20px">Review & Confirm</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Cancel</button>
    </div>
  `

  const withdrawMethod = document.getElementById('withdrawMethod')
  const amountInput = document.getElementById('withdrawAmount')
  const bankAccountContainer = document.getElementById('bankAccountContainer')
  const feeInfo = document.getElementById('feeInfo')
  const amountPreview = document.getElementById('amountPreview')
  const selectedBankAccount = document.getElementById('selectedBankAccount')
  const bankDetails = document.getElementById('bankDetails')

  // Show/hide bank account selection based on method
  withdrawMethod.onchange = () => {
    bankAccountContainer.style.display = withdrawMethod.value === 'bank' ? 'block' : 'none'
    feeInfo.style.display = withdrawMethod.value === 'bank' ? 'block' : 'none'
    updateFeeCalculation()
  }

  // Update fee calculation and bank details
  const updateFeeCalculation = () => {
    const amount = Number(amountInput.value) || 0
    const fee = Math.round(amount * (withdrawFeePercent / 100))
    const net = amount - fee
    
    document.getElementById('feeAmount').textContent = formatMoney(fee)
    document.getElementById('netAmount').textContent = formatMoney(net)
    
    if (selectedBankAccount && selectedBankAccount.value) {
      const idx = Number(selectedBankAccount.value)
      const method = cashoutMethods[idx]
      if (method) {
        bankDetails.style.display = 'block'
        document.getElementById('detailBank').textContent = method.bank
        document.getElementById('detailAccount').textContent = method.account
        document.getElementById('detailHolder').textContent = method.holderName
      }
    }
  }

  amountInput.oninput = () => {
    amountPreview.textContent = formatMoney(Number(amountInput.value) || 0)
    updateFeeCalculation()
  }

  if (selectedBankAccount) {
    selectedBankAccount.onchange = updateFeeCalculation
  }

  const addBankQuickBtn = document.getElementById('addBankQuickBtn')
  if (addBankQuickBtn) {
    addBankQuickBtn.onclick = showAddBankAccount
  }

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  
  document.getElementById('confirmWithdrawBtn').onclick = () => {
    const amount = Number(amountInput.value)
    const method = withdrawMethod.value

    if (!method) return alert('Please select a withdrawal method ❌')
    if (!amount || amount <= 0) return alert('Enter a valid amount ❌')
    if (amount > balance) return alert('Insufficient balance ❌')
    if (amount < 1000) return alert('Minimum withdrawal is ₦1,000 ❌')

    if (method === 'bank') {
      if (!selectedBankAccount || !selectedBankAccount.value) {
        return alert('Please select a bank account ❌')
      }
      const idx = Number(selectedBankAccount.value)
      const bankAccount = cashoutMethods[idx]
      if (!bankAccount) return alert('Invalid bank account ❌')
      
      showWithdrawalConfirmation(amount, method, bankAccount, withdrawFeePercent)
    } else if (method === 'card') {
      showWithdrawalConfirmation(amount, method, null, withdrawFeePercent)
    }
  }
}

function showWithdrawalConfirmation(amount, method, bankAccount, feePercent) {
  const fee = Math.round(amount * (feePercent / 100))
  const net = amount - fee
  
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Confirm Withdrawal</h2>
      </div>

      <div class="confirmation-card">
        <div class="confirmation-head">
          <span class="recipient-badge">${method === 'bank' ? '🏦' : '💳'}</span>
          <div>
            <small>Withdrawal Details</small>
            <strong>${method === 'bank' ? 'Bank Transfer' : 'Card Withdrawal'}</strong>
          </div>
        </div>

        <div class="wallet-card" style="margin:16px 0;">
          <div class="detail-row">
            <span>Gross Amount</span>
            <strong>${formatMoney(amount)}</strong>
          </div>
          <div class="detail-row" style="border-top:1px solid rgba(255,255,255,0.06);padding-top:8px;margin-top:8px;">
            <span>Withdrawal Fee (${feePercent}%)</span>
            <strong style="color:#ff8a8a;">-${formatMoney(fee)}</strong>
          </div>
          <div class="detail-row" style="border-top:1px solid rgba(255,255,255,0.06);padding-top:8px;margin-top:8px;">
            <span>You'll Receive</span>
            <strong style="color:#18e06f;">${formatMoney(net)}</strong>
          </div>
        </div>

        ${method === 'bank' ? `
          <div class="wallet-card">
            <small style="color:#a7b3c4;display:block;margin-bottom:8px;">📤 Receiving Account</small>
            <div style="padding:12px;background:rgba(24,224,111,0.08);border-radius:10px;">
              <strong>${bankAccount.bank}</strong><br/>
              <small style="color:#a7b3c4;">Account: ${bankAccount.account}</small><br/>
              <small style="color:#a7b3c4;">Name: ${bankAccount.holderName}</small><br/>
              <small style="color:#a7b3c4;">Type: ${bankAccount.accountType}</small>
            </div>
          </div>
          
          <div style="background:rgba(24,224,111,0.08);padding:12px;border-radius:12px;margin:16px 0;">
            <small style="color:#a7b3c4;">⏱️ Processing Time</small><br/>
            <small><strong>1-3 business days</strong></small><br/>
            <small style="color:#a7b3c4;font-size:11px;margin-top:4px;display:block;">Funds will be deposited to your account</small>
          </div>
        ` : `
          <div style="background:rgba(24,224,111,0.08);padding:12px;border-radius:12px;margin:16px 0;">
            <small style="color:#a7b3c4;">💳 Card Withdrawal</small><br/>
            <small><strong>Instant</strong></small><br/>
            <small style="color:#a7b3c4;font-size:11px;margin-top:4px;display:block;">Funds credited directly to your card</small>
          </div>
        `}
      </div>

      <button id="finalConfirmBtn" class="primary-btn" style="margin-top:20px">Complete Withdrawal</button>
      <button id="backEditBtn" class="outline-btn" style="margin-top:12px">Go Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showWithdraw
  document.getElementById('backEditBtn').onclick = showWithdraw
  
  document.getElementById('finalConfirmBtn').onclick = () => {
    // Deduct from balance (including fee)
    balance -= amount
    saveBalance()
    
    // Add transaction
    addTransaction(`Withdrawal via ${method === 'bank' ? bankAccount.bank : 'Card'}`, amount, 'debit')
    
    // Record activity
    recordAccountActivity(
      'Withdrawal requested',
      `${formatMoney(net)} to ${method === 'bank' ? bankAccount.bank + ' • ' + bankAccount.account : 'Card'}`,
      'Processing'
    )
    
    // Show success message
    app.innerHTML = `
      <div class="mobile-app" style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;padding:20px;">
        <div style="text-align:center;">
          <div style="font-size:64px;margin-bottom:16px;">✅</div>
          <h2 style="margin-bottom:8px;">Withdrawal Successful!</h2>
          <p style="color:#a7b3c4;margin-bottom:20px;">Your withdrawal has been initiated</p>
          
          <div class="wallet-card" style="text-align:left;margin:20px 0;">
            <div class="detail-row">
              <span>Amount</span>
              <strong>${formatMoney(net)}</strong>
            </div>
            <div class="detail-row">
              <span>Destination</span>
              <strong>${method === 'bank' ? bankAccount.bank : 'Debit Card'}</strong>
            </div>
            <div class="detail-row">
              <span>Status</span>
              <strong style="color:#18e06f;">Processing</strong>
            </div>
          </div>
          
          <p style="color:#a7b3c4;font-size:12px;margin:20px 0;">Reference ID: WTH${Math.random().toString(36).substr(2, 9).toUpperCase()}</p>
          
          <button id="doneBtn" class="primary-btn" style="width:100%;margin-top:20px;">Done</button>
        </div>
      </div>
    `
    
    document.getElementById('doneBtn').onclick = showDashboard
  }
}

function showWallet() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>My Wallet</h2>
      </div>
      <div class="wallet-card premium wallet-detail">
        <div class="wallet-top">
          <span>Available Balance</span>
          <button id="toggleBalanceBtn" class="icon-btn" aria-label="Toggle balance visibility" style="width:32px;height:32px;font-size:16px;">${isBalanceHidden ? '🙈' : '👁️'}</button>
        </div>
        <h1>${getMaskedBalanceText()}</h1>
        <p>Naira Wallet</p>
      </div>
      <div class="section-title">
        <h2>Quick Actions</h2>
      </div>
      <div class="grid">
        <div class="card" id="walletSendBtn">↗️<br>Send</div>
        <div class="card" id="walletTopUpBtn">💳<br>Top Up</div>
        <div class="card" id="walletAirtimeBtn">📱<br>Airtime</div>
        <div class="card" id="walletBillsBtn">🧾<br>Bills</div>
      </div>
      <button id="backHomeBtn" class="primary-btn" style="margin-top: 20px;">Back to Dashboard</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('walletSendBtn').onclick = showTransfer
  document.getElementById('walletTopUpBtn').onclick = showAddMoneyEnhanced
  document.getElementById('walletAirtimeBtn').onclick = showAirtime
  document.getElementById('walletBillsBtn').onclick = showBills
  document.getElementById('toggleBalanceBtn').onclick = () => {
    isBalanceHidden = !isBalanceHidden
    saveBalanceVisibility()
    showWallet()
  }
}

function showAirtime() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Buy Airtime</h2>
      </div>
      <input id="airtimePhone" class="input" type="tel" placeholder="Phone number e.g. +234 812 345 6789" />
      <select id="airtimeNetwork" class="input currency-select">
        <option value="">Select network</option>
        <option>MTN</option>
        <option>Airtel</option>
        <option>Glo</option>
        <option>9mobile</option>
      </select>
      <input id="airtimeAmount" class="input" type="number" placeholder="Enter amount e.g. 1000" />
      <button id="buyBtn" class="primary-btn">Buy Airtime</button>
      <button id="backBtnAlt" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `
  document.getElementById('buyBtn').onclick = async () => {
    const phone = document.getElementById('airtimePhone').value.trim()
    const network = document.getElementById('airtimeNetwork').value
    const amount = Number(document.getElementById('airtimeAmount').value)
    if (!phone) return alert('Enter a valid phone number ❌')
    if (!network) return alert('Select your mobile network ❌')
    if (!amount || amount <= 0) return alert('Enter a valid amount ❌')
    if (amount > balance) return alert('Insufficient balance ❌')

    const button = document.getElementById('buyBtn')
    button.disabled = true
    button.textContent = 'Processing...'
    try {
      const data = await serviceRequest('airtime', { phone, network, amount })
      await syncWalletFromDatabase()
      alert(`Airtime purchased successfully 🎉\n${network} • ${phone}\n₦${amount.toLocaleString()} deducted`)
      showDashboard()
    } catch (error) {
      alert(`${error.message} ❌`)
      button.disabled = false
      button.textContent = 'Buy Airtime'
    }
  }
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backBtnAlt').onclick = showDashboard
}

function showData() {
  const dataPlans = {
    MTN: [
      { id: '500mb', label: '500MB', amount: 500 },
      { id: '1gb', label: '1GB', amount: 800 },
      { id: '2gb', label: '2GB', amount: 1200 },
      { id: '3gb', label: '3GB', amount: 1500 },
      { id: '5gb', label: '5GB', amount: 2000 },
      { id: '10gb', label: '10GB', amount: 3500 }
    ],
    Airtel: [
      { id: '500mb', label: '500MB', amount: 500 },
      { id: '1gb', label: '1GB', amount: 800 },
      { id: '2gb', label: '2GB', amount: 1200 },
      { id: '5gb', label: '5GB', amount: 2000 },
      { id: '10gb', label: '10GB', amount: 3500 }
    ],
    Glo: [
      { id: '500mb', label: '500MB', amount: 500 },
      { id: '1.5gb', label: '1.5GB', amount: 700 },
      { id: '2.6gb', label: '2.6GB', amount: 1000 },
      { id: '5.8gb', label: '5.8GB', amount: 2000 },
      { id: '10gb', label: '10GB', amount: 3000 }
    ],
    '9mobile': [
      { id: '500mb', label: '500MB', amount: 500 },
      { id: '1gb', label: '1GB', amount: 800 },
      { id: '2gb', label: '2GB', amount: 1200 },
      { id: '3gb', label: '3GB', amount: 1500 },
      { id: '7gb', label: '7GB', amount: 2500 }
    ]
  }

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Buy Data Bundle</h2>
      </div>
      <input id="dataPhone" class="input" placeholder="Enter phone number" />
      <select id="dataNetwork" class="input currency-select">
        <option value="">Select network</option>
        <option>MTN</option>
        <option>Airtel</option>
        <option>Glo</option>
        <option>9mobile</option>
      </select>
      <select id="bundle" class="input" disabled>
        <option value="">Select a network first</option>
      </select>
      <button id="buyDataBtn" class="primary-btn">Buy Data</button>
      <button id="backBtnAlt" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `
  const networkInput = document.getElementById('dataNetwork')
  const planInput = document.getElementById('bundle')
  const updatePlans = () => {
    const plans = dataPlans[networkInput.value] || []
    planInput.disabled = plans.length === 0
    planInput.innerHTML = plans.length
      ? plans.map(plan => `<option value="${plan.id}" data-amount="${plan.amount}">${plan.label} - ${formatMoney(plan.amount)}</option>`).join('')
      : '<option value="">Select a network first</option>'
  }

  networkInput.onchange = updatePlans

  document.getElementById('buyDataBtn').onclick = async () => {
    const phone = document.getElementById('dataPhone').value.trim()
    const network = networkInput.value
    const plan = planInput.options[planInput.selectedIndex]
    const amount = Number(plan?.dataset.amount)
    if (!phone) return alert('Enter phone number ❌')
    if (!network) return alert('Select your mobile network ❌')
    if (!plan?.value || !amount) return alert('Select a data bundle ❌')
    if (amount > balance) return alert('Insufficient balance ❌')

    const button = document.getElementById('buyDataBtn')
    button.disabled = true
    button.textContent = 'Processing...'
    try {
      const data = await serviceRequest('data', { phone, network, plan: plan.value, amount })
      await syncWalletFromDatabase()
      alert(`Data purchased successfully 🎉\n${network} • ${phone}\n₦${amount.toLocaleString()} deducted`)
      showDashboard()
    } catch (error) {
      alert(`${error.message} ❌`)
      button.disabled = false
      button.textContent = 'Buy Data'
    }
  }
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backBtnAlt').onclick = showDashboard
}

function showPortfolio() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Portfolio</h2>
      </div>
      <div class="wallet-card portfolio-panel">
        <div class="coin-row">
          <span>₿ Bitcoin</span>
          <strong>₦4,850,000</strong>
        </div>
        <div class="coin-row">
          <span>Ξ Ethereum</span>
          <strong>₦650,000</strong>
        </div>
        <div class="coin-row">
          <span>₮ USDT</span>
          <strong>₦280,000</strong>
        </div>
      </div>
      <button id="backHomeBtn" class="primary-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

function showSavings() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Savings Goals</h2>
      </div>
      <div class="goal-list">
        ${goals.map(renderGoalCard).join('')}
      </div>
      <button id="backHomeBtn" class="primary-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.querySelectorAll('.goal-action').forEach(button => {
    button.onclick = event => {
      const goalId = event.currentTarget.dataset.goalId
      const goal = goals.find(item => item.id === goalId)
      if (!goal) return
      goal.saved = Math.min(goal.saved + 10000, goal.target)
      saveGoals()
      showSavings()
    }
  })
}

function showRewards() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Rewards</h2>
      </div>
      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>Cashback Balance</span>
          <span>🎁</span>
        </div>
        <h1>${formatMoney(cashbackBalance)}</h1>
        <p>Available rewards</p>
      </div>

      <div class="exchange-panel" style="margin-top: 18px;">
        <div class="setting-row">
          <div>
            <strong>Welcome bonus</strong>
            <small>₦1,500 available after your first trade</small>
          </div>
          <span class="toggle ${welcomeBonusClaimed ? 'on' : ''}">${welcomeBonusClaimed ? 'Claimed' : 'Locked'}</span>
        </div>
        <div class="setting-row">
          <div>
            <strong>Weekly cashback</strong>
            <small>₦1,250 this week</small>
          </div>
          <span class="toggle on">Active</span>
        </div>
        <div class="setting-row">
          <div>
            <strong>Referral bonus</strong>
            <small>Earn ₦5,000 for each friend</small>
          </div>
          <button class="tiny-btn">Invite</button>
        </div>
      </div>

      <button id="claimRewardBtn" class="primary-btn" style="margin-top:20px">Claim Cashback</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('claimRewardBtn').onclick = () => {
    if (cashbackBalance <= 0) {
      alert('No cashback available to claim yet ❌')
      return
    }

    const amount = cashbackBalance
    balance += amount
    cashbackBalance = 0
    saveBalance()
    saveCashback()
    addTransaction('Reward Cashback', amount, 'credit')
    alert(`${formatMoney(amount)} cashback credited to your wallet ✅`)
    showDashboard()
  }
}

function showInsights() {
  const monthlySpent = [24000, 38000, 42000, 56000, 43000, 66000]
  const topCategories = [
    { name: 'Shopping', amount: 28000, color: '#18e06f' },
    { name: 'Bills', amount: 24500, color: '#56d5ff' },
    { name: 'Food', amount: 19800, color: '#f7c948' },
    { name: 'Transport', amount: 16400, color: '#ff8a8a' }
  ]

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Spending Insights</h2>
      </div>

      <div class="insight-panel">
        <div class="insight-metrics">
          <div>
            <small>Spent this month</small>
            <strong>${formatMoney(66400)}</strong>
          </div>
          <div>
            <small>Saved</small>
            <strong>${formatMoney(18250)}</strong>
          </div>
        </div>

        <div class="chart-bars">
          ${monthlySpent.map((value, index) => `
            <div class="bar-column">
              <span class="bar" style="height:${Math.min((value / 66000) * 100, 100)}%;"></span>
              <small>${['Jan','Feb','Mar','Apr','May','Jun'][index]}</small>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="insight-list">
        ${topCategories.map(item => `
          <div class="insight-item">
            <div class="insight-label">
              <span class="dot" style="background:${item.color};"></span>
              <span>${item.name}</span>
            </div>
            <strong>${formatMoney(item.amount)}</strong>
          </div>
        `).join('')}
      </div>

      <button id="backHomeBtn" class="primary-btn" style="margin-top:20px">Back to Dashboard</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

function showInvestmentPlans() {
  const plans = [
    { id: 'flex', name: 'Flex Savings', returnRate: '8.4%', min: 5000, duration: '12 months' },
    { id: 'treasury', name: 'Treasury', returnRate: '10.2%', min: 15000, duration: '6 months' },
    { id: 'impact', name: 'Impact Vault', returnRate: '9.1%', min: 10000, duration: '9 months' }
  ]

  let selectedPlanId = plans[0].id

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Investment Plans</h2>
      </div>

      <div class="plan-panel">
        ${plans.map(plan => `
          <div class="plan-option ${plan.id === selectedPlanId ? 'selected' : ''}" data-plan-id="${plan.id}">
            <div>
              <strong>${plan.name}</strong>
              <small>${plan.returnRate} return • ${plan.duration}</small>
            </div>
            <span>Min ${formatMoney(plan.min)}</span>
          </div>
        `).join('')}
      </div>

      <div class="plan-summary">
        <label class="field-label">Monthly contribution</label>
        <input id="planAmount" class="input" type="number" value="20000" />
      </div>

      <button id="startPlanBtn" class="primary-btn" style="margin-top:20px">Start Plan</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard

  document.querySelectorAll('.plan-option').forEach(option => {
    option.onclick = () => {
      selectedPlanId = option.dataset.planId
      document.querySelectorAll('.plan-option').forEach(item => item.classList.toggle('selected', item === option))
    }
  })

  document.getElementById('startPlanBtn').onclick = () => {
    const amount = Number(document.getElementById('planAmount').value)
    if (!amount || amount <= 0) return alert('Enter a valid contribution ❌')
    if (amount > balance) return alert('Insufficient balance ❌')

    const plan = plans.find(item => item.id === selectedPlanId) || plans[0]
    balance -= amount
    saveBalance()
    addTransaction(`Investment: ${plan.name}`, amount, 'debit')

    goals.push({
      id: `plan-${Date.now()}`,
      name: `${plan.name} Plan`,
      target: amount * 12,
      saved: amount,
      color: '#18e06f'
    })
    saveGoals()

    alert(`Savings plan started ✅\n${plan.name} • ${plan.returnRate} estimated return`)
    showDashboard()
  }
}

function showBudgetPlanner() {
  const budget = {
    essentials: 45000,
    lifestyle: 25000,
    savings: 30000,
    investing: 20000
  }

  const total = Object.values(budget).reduce((sum, value) => sum + value, 0)

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Budget Planner</h2>
      </div>

      <div class="budget-card">
        <div class="budget-total">
          <small>Monthly budget</small>
          <strong>${formatMoney(total)}</strong>
        </div>

        <div class="budget-list">
          <div class="budget-row">
            <span>Essentials</span>
            <strong>${formatMoney(budget.essentials)}</strong>
          </div>
          <div class="budget-row">
            <span>Lifestyle</span>
            <strong>${formatMoney(budget.lifestyle)}</strong>
          </div>
          <div class="budget-row">
            <span>Savings</span>
            <strong>${formatMoney(budget.savings)}</strong>
          </div>
          <div class="budget-row">
            <span>Investing</span>
            <strong>${formatMoney(budget.investing)}</strong>
          </div>
        </div>
      </div>

      <div class="budget-quick">
        <label class="field-label">Set aside for essentials</label>
        <input id="budgetEssentials" class="input" type="number" value="45000" />
        <label class="field-label">Set aside for lifestyle</label>
        <input id="budgetLifestyle" class="input" type="number" value="25000" />
      </div>

      <button id="saveBudgetBtn" class="primary-btn" style="margin-top:20px">Save Budget</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('saveBudgetBtn').onclick = () => {
    const essentials = Number(document.getElementById('budgetEssentials').value)
    const lifestyle = Number(document.getElementById('budgetLifestyle').value)

    if (!essentials || !lifestyle || essentials <= 0 || lifestyle <= 0) {
      return alert('Enter valid value(s) ❌')
    }

    alert(`Budget updated ✅\nEssentials: ${formatMoney(essentials)}\nLifestyle: ${formatMoney(lifestyle)}`)
    showDashboard()
  }
}

function showSubscriptions() {
  const totalMonthly = subscriptions.reduce((sum, sub) => sub.status === 'Active' ? sum + sub.amount : sum, 0)

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Subscriptions</h2>
      </div>

      <div class="wallet-card premium" style="margin-bottom:16px;">
        <div class="wallet-top">
          <span>Monthly Active Spend</span>
          <span class="status">${formatMoney(totalMonthly)}</span>
        </div>
        <small style="opacity:0.9;">${subscriptions.filter(s => s.status === 'Active').length} active subscription(s)</small>
      </div>

      <div class="subscription-list">
        ${subscriptions.map((item, idx) => `
          <div class="subscription-item">
            <div>
              <strong>${item.name}</strong>
              <small>${item.frequency} • Next: ${item.nextBilling}</small>
            </div>
            <div class="subscription-meta">
              <span>${formatMoney(item.amount)}</span>
              <button id="toggleSubBtn${idx}" class="tiny-btn">${item.status === 'Active' ? 'Pause' : 'Resume'}</button>
            </div>
          </div>
        `).join('')}
      </div>

      <button id="addSubBtn" class="primary-btn" style="margin-top:20px">Add Subscription</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard

  subscriptions.forEach((item, idx) => {
    document.getElementById(`toggleSubBtn${idx}`).onclick = () => {
      item.status = item.status === 'Active' ? 'Paused' : 'Active'
      saveSubscriptions()
      alert(`${item.name} ${item.status === 'Active' ? 'resumed ✅' : 'paused ⏸️'}`)
      showSubscriptions()
    }
  })

  document.getElementById('addSubBtn').onclick = () => {
    alert('New subscription flow ready ✅')
  }
}

function showSavingsVault() {
  const vaultPlans = [
    { name: 'Emergency Vault', target: 150000, saved: 95000, lock: '6 months' },
    { name: 'School Reserve', target: 200000, saved: 120000, lock: '9 months' },
    { name: 'Travel Lockbox', target: 75000, saved: 28000, lock: '4 months' }
  ]

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Savings Vault</h2>
      </div>

      <div class="vault-header">
        <small>Total locked</small>
        <strong>${formatMoney(243000)}</strong>
      </div>

      <div class="vault-list">
        ${vaultPlans.map(plan => {
          const percent = Math.min((plan.saved / plan.target) * 100, 100)
          return `
            <div class="vault-item">
              <div class="vault-topline">
                <strong>${plan.name}</strong>
                <span>${plan.lock}</span>
              </div>
              <div class="goal-meta">
                <span>${formatMoney(plan.saved)}</span>
                <span>${formatMoney(plan.target)}</span>
              </div>
              <div class="progress-bar">
                <div class="progress-fill" style="width:${percent}%; background:#18e06f;"></div>
              </div>
            </div>
          `
        }).join('')}
      </div>

      <div class="vault-add">
        <label class="field-label">Add to vault</label>
        <input id="vaultAmount" class="input" type="number" value="15000" />
      </div>

      <button id="saveVaultBtn" class="primary-btn" style="margin-top:20px">Add Money</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('saveVaultBtn').onclick = () => {
    const amount = Number(document.getElementById('vaultAmount').value)
    if (!amount || amount <= 0) return alert('Enter a valid amount ❌')
    if (amount > balance) return alert('Insufficient balance ❌')

    balance -= amount
    saveBalance()
    addTransaction('Vault Deposit', amount, 'debit')
    alert(`Added to Savings Vault ✅\n${formatMoney(amount)} locked in.`)
    showDashboard()
  }
}

function showAutoSave() {
  const isEnabled = localStorage.getItem('ogx_autosave') === 'true'

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Auto Save</h2>
      </div>

      <div class="autosave-panel">
        <div class="autosave-hero">
          <small>Next transfer</small>
          <strong>${formatMoney(12500)}</strong>
          <span>Friday • 9:00 AM</span>
        </div>

        <div class="autosave-metrics">
          <div>
            <small>Saved this month</small>
            <strong>${formatMoney(60000)}</strong>
          </div>
          <div>
            <small>Target</small>
            <strong>${formatMoney(150000)}</strong>
          </div>
        </div>

        <div class="setting-row">
          <div>
            <strong>Smart save rule</strong>
            <small>Round up your purchases</small>
          </div>
          <span class="toggle ${isEnabled ? 'on' : ''}">${isEnabled ? 'On' : 'Off'}</span>
        </div>
        <div class="setting-row">
          <div>
            <strong>Transfer amount</strong>
            <small>₦12,500 every Friday</small>
          </div>
          <button class="tiny-btn">Edit</button>
        </div>
        <div class="setting-row">
          <div>
            <strong>Destination</strong>
            <small>Emergency fund vault</small>
          </div>
          <button class="tiny-btn">View</button>
        </div>
      </div>

      <button id="toggleAutosaveBtn" class="primary-btn" style="margin-top:20px">${isEnabled ? 'Pause Auto Save' : 'Turn on Auto Save'}</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('toggleAutosaveBtn').onclick = () => {
    const nextEnabled = localStorage.getItem('ogx_autosave') !== 'true'
    localStorage.setItem('ogx_autosave', String(nextEnabled))
    alert(nextEnabled ? 'Auto Save enabled ✅' : 'Auto Save paused ⏸️')
    showAutoSave()
  }
}

function showCurrencyExchange() {
  const rates = {
    NGN: 1,
    USD: 1500,
    EUR: 1700,
    GBP: 2000
  }

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Currency Exchange</h2>
      </div>

      <div class="exchange-panel">
        <div class="rate-box">
          <small>Live rate</small>
          <strong>1 USD = ₦1,500</strong>
        </div>

        <label class="field-label">You send</label>
        <div class="currency-row">
          <input id="exchangeAmount" class="input" type="number" value="25000" />
          <select id="fromCurrency" class="input currency-select">
            <option value="NGN">NGN</option>
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
          </select>
        </div>

        <div class="swap-pill">⇅</div>

        <label class="field-label">Recipient gets</label>
        <div class="currency-row">
          <input id="convertedAmount" class="input" value="16.67" readonly />
          <select id="toCurrency" class="input currency-select">
            <option value="USD">USD</option>
            <option value="NGN">NGN</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
          </select>
        </div>
      </div>

      <button id="convertBtn" class="primary-btn" style="margin-top:20px">Convert Now</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  const amountInput = document.getElementById('exchangeAmount')
  const fromCurrency = document.getElementById('fromCurrency')
  const toCurrency = document.getElementById('toCurrency')
  const convertedAmount = document.getElementById('convertedAmount')

  function updateExchangePreview() {
    const amount = Number(amountInput.value) || 0
    const from = fromCurrency.value
    const to = toCurrency.value
    const base = Math.max(rates[from] || 1, 1)
    const target = Math.max(rates[to] || 1, 1)
    const result = amount * (base / target)
    convertedAmount.value = result > 0 ? result.toFixed(2) : '0.00'
  }

  amountInput.oninput = updateExchangePreview
  fromCurrency.onchange = updateExchangePreview
  toCurrency.onchange = updateExchangePreview

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('convertBtn').onclick = () => {
    const amount = Number(amountInput.value)
    if (!amount || amount <= 0) return alert('Enter a valid amount ❌')
    const from = fromCurrency.value
    const to = toCurrency.value
    const result = amount * ((rates[from] || 1) / (rates[to] || 1))

    alert(`Exchange summary ✅\n${formatMoney(amount)} ${from} → ${result.toFixed(2)} ${to}`)
    showDashboard()
  }
}

function showSupportCenter() {
  const helpTopics = [
    { title: 'Failed transfer', icon: '⚠️', body: 'Review wallet balance and retry after 30 mins.' },
    { title: 'Card frozen', icon: '🔒', body: 'Unlock from card settings or contact support.' },
    { title: 'Account upgrade', icon: '⭐', body: 'Upgrade your account for higher limits and rewards.' }
  ]

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Help & Support</h2>
      </div>

      <div class="support-hero">
        <strong>How can we help?</strong>
        <p>Our support team is available 24/7 for wallet issues.</p>
      </div>

      <div class="support-list">
        ${helpTopics.map(topic => `
          <div class="support-item">
            <div class="support-icon">${topic.icon}</div>
            <div class="support-copy">
              <strong>${topic.title}</strong>
              <p>${topic.body}</p>
            </div>
          </div>
        `).join('')}
      </div>

      <button id="contactBtn" class="primary-btn" style="margin-top:20px">Contact Support</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('contactBtn').onclick = () => alert('Support chat launched ✅')
}

function showKYCFlow() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>KYC Verification</h2>
      </div>

      <div class="kyc-panel">
        <div class="kyc-header">
          <span class="kyc-badge">ID</span>
          <div>
            <small>Identity check</small>
            <strong>Verify your account</strong>
          </div>
        </div>

        <div class="kyc-step-list">
          <div class="kyc-step complete">
            <span>1</span>
            <div>
              <strong>Personal details</strong>
              <small>Completed</small>
            </div>
          </div>
          <div class="kyc-step active">
            <span>2</span>
            <div>
              <strong>Government ID</strong>
              <small>In progress</small>
            </div>
          </div>
          <div class="kyc-step">
            <span>3</span>
            <div>
              <strong>Face match</strong>
              <small>Pending</small>
            </div>
          </div>
        </div>

        <label class="field-label">Upload ID document</label>
        <input class="input" placeholder="Select file" />

        <label class="field-label">Reference number</label>
        <input class="input" placeholder="Enter reference ID" />
      </div>

      <button id="submitKycBtn" class="primary-btn" style="margin-top:20px">Submit for review</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('submitKycBtn').onclick = () => {
    alert('KYC submission received ✅\nReview usually takes 2-4 hours.')
    showDashboard()
  }
}

function showVerificationCenter() {
  const verificationSteps = [
    { label: 'Identity verification', status: 'Verified', tone: 'success' },
    { label: 'BVN / NIN link', status: 'Pending', tone: 'warning' },
    { label: 'Security question', status: 'Verified', tone: 'success' }
  ]

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Verification</h2>
      </div>

      <div class="verify-shell">
        <div class="verify-card">
          <small>Account status</small>
          <strong>Level 2 Verified</strong>
          <span>Higher limits unlocked</span>
        </div>

        <div class="verify-list">
          ${verificationSteps.map(step => `
            <div class="verify-row">
              <span>${step.label}</span>
              <strong class="status-pill ${step.tone}">${step.status}</strong>
            </div>
          `).join('')}
        </div>
      </div>

      <button id="upgradeBtn" class="primary-btn" style="margin-top:20px">Complete Verification</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('upgradeBtn').onclick = () => alert('Verification check submitted ✅')
}

function showSecurityCenter() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Security Center</h2>
      </div>

      <div class="security-panel">
        <div class="security-top">
          <div>
            <small>Protection level</small>
            <strong>High</strong>
          </div>
          <span class="status-pill success">Active</span>
        </div>

        <div class="security-list">
          <div class="security-row">
            <div>
              <strong>Biometric login</strong>
              <small>Face ID / fingerprint</small>
            </div>
            <span class="toggle on">On</span>
          </div>
          <div class="security-row">
            <div>
              <strong>Wallet PIN</strong>
              <small>Change every 90 days</small>
            </div>
            <button class="tiny-btn">Update</button>
          </div>
          <div class="security-row">
            <div>
              <strong>Transaction alerts</strong>
              <small>Instant SMS & push</small>
            </div>
            <span class="toggle on">On</span>
          </div>
          <div class="security-row">
            <div>
              <strong>Trusted devices</strong>
              <small>2 devices approved</small>
            </div>
            <button class="tiny-btn">View</button>
          </div>
        </div>
      </div>

      <button id="manageSecurityBtn" class="primary-btn" style="margin-top:20px">Manage Security</button>
      <button id="deactivateAccountBtn" class="outline-btn" style="margin-top:12px;color:#ff8a8a;border-color:rgba(255,138,138,0.35);">Deactivate account</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('manageSecurityBtn').onclick = () => alert('Security settings updated ✅')
  document.getElementById('deactivateAccountBtn').onclick = async () => {
    const confirmed = window.confirm('Deactivate your OGXpay account? You will be signed out and need support to restore access.')
    if (!confirmed) return
    try {
      const response = await fetch('/api/user/deactivate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('ogx_token')}` }
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Account deactivation failed')
      localStorage.removeItem('ogx_token')
      localStorage.setItem('ogx_onboarding', 'false')
      alert('Your account has been deactivated ✅')
      showLogin()
    } catch (error) {
      alert(`${error.message} ❌`)
    }
  }
}

function showSettings() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Security & Settings</h2>
      </div>

      <div class="security-panel">
        <div class="security-top">
          <div>
            <small>Protection level</small>
            <strong>${Object.values(securitySettings).filter(Boolean).length >= 4 ? 'High' : 'Medium'}</strong>
          </div>
          <span class="status-pill ${Object.values(securitySettings).filter(Boolean).length >= 4 ? 'success' : 'warning'}">${Object.values(securitySettings).filter(Boolean).length >= 4 ? 'Active' : 'Review'}</span>
        </div>

        <div class="security-list">
          <div class="security-row">
            <div>
              <strong>Biometric login</strong>
              <small>Face ID / fingerprint</small>
            </div>
            <button class="tiny-btn security-toggle" data-key="biometric">${securitySettings.biometric ? 'On' : 'Off'}</button>
          </div>
          <div class="security-row">
            <div>
              <strong>Transaction alerts</strong>
              <small>SMS and push notifications</small>
            </div>
            <button class="tiny-btn security-toggle" data-key="alerts">${securitySettings.alerts ? 'On' : 'Off'}</button>
          </div>
          <div class="security-row">
            <div>
              <strong>Device lock</strong>
              <small>Secure app access on trusted devices</small>
            </div>
            <button class="tiny-btn security-toggle" data-key="deviceLock">${securitySettings.deviceLock ? 'On' : 'Off'}</button>
          </div>
          <div class="security-row">
            <div>
              <strong>Email verification codes</strong>
              <small>Require approval for sensitive actions</small>
            </div>
            <button class="tiny-btn security-toggle" data-key="emailCodes">${securitySettings.emailCodes ? 'On' : 'Off'}</button>
          </div>
          <div class="security-row">
            <div>
              <strong>PIN reminder</strong>
              <small>Prompt when wallet PIN is not used</small>
            </div>
            <button class="tiny-btn security-toggle" data-key="pinReminder">${securitySettings.pinReminder ? 'On' : 'Off'}</button>
          </div>
          <div class="setting-row">
            <div>
              <strong>Theme</strong>
              <small>${isDarkMode ? 'Dark mode enabled' : 'Light mode enabled'}</small>
            </div>
            <button id="themeToggleBtn" class="tiny-btn">${isDarkMode ? 'Dark' : 'Light'}</button>
          </div>
          <div class="setting-row">
            <div>
              <strong>PIN management</strong>
              <small>Reset or change your wallet PIN</small>
            </div>
            <button id="changePinBtn" class="tiny-btn">Change</button>
          </div>
          <div class="setting-row">
            <div>
              <strong>Account activity</strong>
              <small>Recent logins and account actions</small>
            </div>
            <button id="accountActivityBtn" class="tiny-btn">View</button>
          </div>
          <div class="setting-row">
            <div>
              <strong>Trusted devices</strong>
              <small>Manage approved devices</small>
            </div>
            <button id="trustedDevicesBtn" class="tiny-btn">View</button>
          </div>
          <div class="setting-row">
            <div>
              <strong>Logout</strong>
              <small>Sign out of this device</small>
            </div>
            <button id="logoutSettingBtn" class="tiny-btn">Logout</button>
          </div>
        </div>
      </div>

      <button id="backHomeBtn" class="primary-btn" style="margin-top:20px">Back to Dashboard</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('changePinBtn').onclick = showChangePin
  document.getElementById('accountActivityBtn').onclick = showAccountActivity
  document.getElementById('trustedDevicesBtn').onclick = showDeviceManagement
  document.getElementById('themeToggleBtn').onclick = () => {
    isDarkMode = !isDarkMode
    saveThemePreference()
    applyTheme()
    showSettings()
  }
  document.querySelectorAll('.security-toggle').forEach(button => {
    button.onclick = () => {
      const key = button.dataset.key
      const labelMap = {
        biometric: 'Biometric login',
        alerts: 'Transaction alerts',
        deviceLock: 'Device lock',
        emailCodes: 'Email verification codes',
        pinReminder: 'PIN reminder'
      }
      securitySettings[key] = !securitySettings[key]
      saveSecuritySettings()
      recordAccountActivity(labelMap[key] || 'Security setting', `${securitySettings[key] ? 'enabled' : 'disabled'} for this account`, securitySettings[key] ? 'Updated' : 'Changed')
      showSettings()
    }
  })
  document.getElementById('logoutSettingBtn').onclick = () => {
    const confirmed = window.confirm('Log out of OGXpay?')
    if (!confirmed) return
    localStorage.setItem('ogx_onboarding', 'false')
    showLogin()
  }
}

function showDeviceManagement() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Trusted Devices</h2>
      </div>

      <div class="security-panel">
        <div class="security-list">
          ${trustedDevices.map(device => `
            <div class="security-row">
              <div>
                <strong>${device.name}</strong>
                <small>${device.location} • ${device.lastSeen}</small>
              </div>
              <span class="status-pill ${device.active ? 'success' : 'warning'}">${device.active ? 'Active' : 'Paused'}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <button id="revokeBtn" class="outline-btn" style="margin-top:20px">Revoke Selected Device</button>
      <button id="backHomeBtn" class="primary-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showSettings
  document.getElementById('backHomeBtn').onclick = showSettings
  document.getElementById('revokeBtn').onclick = () => {
    if (!trustedDevices.length) return
    trustedDevices = trustedDevices.slice(0, -1)
    saveTrustedDevices()
    recordAccountActivity('Device review', 'Removed the least recent device from trusted access', 'Updated')
    showDeviceManagement()
  }
}

function showAccountActivity() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Account Activity</h2>
      </div>

      <div class="security-panel">
        <div class="security-top">
          <div>
            <small>Most recent</small>
            <strong>${accountActivity[0]?.status || 'Secure'}</strong>
          </div>
          <span class="status-pill success">Protected</span>
        </div>

        <div class="security-list">
          ${accountActivity.map(item => `
            <div class="security-row">
              <div>
                <strong>${item.label}</strong>
                <small>${item.detail}</small>
              </div>
              <div style="text-align:right;">
                <small>${item.time}</small><br>
                <span class="status-pill ${item.status === 'Success' ? 'success' : item.status === 'Approved' ? 'success' : item.status === 'Secure' ? 'success' : 'warning'}">${item.status}</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <button id="backHomeBtn" class="primary-btn" style="margin-top:20px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showSettings
  document.getElementById('backHomeBtn').onclick = showSettings
}

function showChangePin() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Change PIN</h2>
      </div>

      <div class="exchange-panel">
        <label class="field-label">Current PIN</label>
        ${passwordInput('currentPin', 'Enter current PIN', 'maxlength="4"')}

        <label class="field-label">New PIN</label>
        ${passwordInput('newPin', 'Enter new 4-digit PIN', 'maxlength="4"')}

        <label class="field-label">Confirm PIN</label>
        ${passwordInput('confirmPin', 'Confirm new PIN', 'maxlength="4"')}
      </div>

      <button id="savePinBtn" class="primary-btn" style="margin-top:20px">Update PIN</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showSettings
  document.getElementById('backHomeBtn').onclick = showSettings
  document.getElementById('savePinBtn').onclick = () => {
    const currentPin = document.getElementById('currentPin').value.trim()
    const newPin = document.getElementById('newPin').value.trim()
    const confirmPin = document.getElementById('confirmPin').value.trim()
    const savedPin = localStorage.getItem('ogx_pin') || ''

    if (!currentPin || !newPin || !confirmPin) return alert('Fill in all PIN fields ❌')
    if (currentPin !== savedPin) return alert('Current PIN is incorrect ❌')
    if (newPin.length !== 4 || Number.isNaN(Number(newPin))) return alert('New PIN must be 4 digits only ❌')
    if (newPin !== confirmPin) return alert('PIN confirmation does not match ❌')

    localStorage.setItem('ogx_pin', newPin)
    recordAccountActivity('PIN change', 'Wallet PIN updated successfully', 'Secure')
    alert('PIN updated successfully ✅')
    showSettings()
  }
}

function showVirtualCard() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Debit Card</h2>
      </div>

      <div class="virtual-card-shell">
        <div class="credit-card">
          <div class="card-chip"></div>
          <div class="card-brand">OGXpay</div>
          <div class="card-number">5432  9810  7442  7691</div>
          <div class="card-meta">
            <span><small>Card Holder</small><strong>${currentUser.fullName}</strong></span>
            <span><small>Valid Thru</small><strong>09/29</strong></span>
          </div>
        </div>
      </div>

      <div class="card-action-list">
        <div class="card-row">
          <span>Card Status</span>
          <strong>Active</strong>
        </div>
        <div class="card-row">
          <span>Card Limit</span>
          <strong>${formatMoney(500000)}</strong>
        </div>
        <div class="card-row">
          <span>Spending</span>
          <strong>${formatMoney(65000)}</strong>
        </div>
      </div>

      <button id="freezeCardBtn" class="outline-btn" style="margin-top:20px">Freeze Card</button>
      <button id="backHomeBtn" class="primary-btn" style="margin-top:12px">Back to Dashboard</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('freezeCardBtn').onclick = () => {
    alert('Debit card frozen successfully ✅')
  }
}

function showRecurringTransfers() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Recurring Transfers</h2>
      </div>
      <div class="wallet-card transaction-panel">
        ${recurringTransfers.length
          ? recurringTransfers.map(item => `
              <div class="tx-item">
                <div>
                  <strong>${item.name}</strong><br>
                  <small>${item.frequency} • ${item.nextRun}</small>
                </div>
                <span class="tx-minus">-${formatMoney(item.amount)}</span>
              </div>
            `).join('')
          : '<p class="empty-state">No recurring transfers yet</p>'}
      </div>
      <button id="backHomeBtn" class="primary-btn" style="margin-top:20px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

function showNotifications() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Notifications</h2>
      </div>
      <div class="notification-list">
        ${notifications.length ? notifications.map(item => `
          <div class="notification-item ${item.unread ? 'unread' : ''}">
            <div class="notif-icon ${item.kind || 'payment'}">${item.kind === 'security' ? '🔒' : item.kind === 'reward' ? '🎁' : item.kind === 'payment' ? '↗' : '•'}</div>
            <div class="notif-body">
              <div class="notif-header">
                <strong>${item.title || 'Update'}</strong>
                <span class="notif-time">${item.time || 'Recently'}</span>
              </div>
              <p>${item.message || 'No details available.'}</p>
            </div>
          </div>
        `).join('') : '<p class="notification-empty">No notifications yet.</p>'}
      </div>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

function showTransfer() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Send Money</h2>
      </div>
      <div class="exchange-panel" style="margin-bottom:16px;">
        <label class="field-label" for="transferDestination">Send to</label>
        <select id="transferDestination" class="input currency-select">
          <option value="wallet">OGXpay user</option>
          <option value="bank">Local bank account</option>
        </select>
        <p id="transferHint" style="color:#a7b3c4;margin:8px 0 0;font-size:13px;">The recipient must have an OGXpay account.</p>
      </div>
      <div id="walletRecipientFields">
        <label class="field-label" for="receiverName">OGXpay username, phone, or email</label>
        <input id="receiverName" class="input" placeholder="Enter OGXpay user details" />
      </div>
      <div id="bankRecipientFields" style="display:none;">
        <label class="field-label" for="bankSearch">Search local bank</label>
        <input id="bankSearch" class="input" type="search" placeholder="Start typing a bank name" autocomplete="off" />
        <div id="bankSearchResults" class="bank-search-results" aria-live="polite"></div>
        <label class="field-label" for="bankName">Select bank</label>
        <select id="bankName" class="input currency-select">
          <option value="">Select your bank</option>
          ${localBankOptions.map(bank => `<option>${bank}</option>`).join('')}
        </select>
        <label class="field-label" for="accountNumber">Account number</label>
        <input id="accountNumber" class="input" inputmode="numeric" maxlength="10" placeholder="Enter 10-digit account number" />
        <button id="verifyBankBtn" class="outline-btn" type="button" style="margin-top:12px">Verify account</button>
        <div id="bankAccountNameFields" style="display:none;">
          <label class="field-label" for="accountName">Account name</label>
          <input id="accountName" class="input" placeholder="Account name" readonly />
          <small id="bankVerificationStatus" style="display:block;margin-top:8px;"></small>
        </div>
      </div>
      <button id="continueRecipientBtn" class="primary-btn" style="margin-top:20px">Continue</button>
      <button id="backBtnAlt" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `
  const destinationSelect = document.getElementById('transferDestination')
  const walletRecipientFields = document.getElementById('walletRecipientFields')
  const bankRecipientFields = document.getElementById('bankRecipientFields')
  const transferHint = document.getElementById('transferHint')
  const bankSearch = document.getElementById('bankSearch')
  const bankSelect = document.getElementById('bankName')
  const bankSearchResults = document.getElementById('bankSearchResults')
  const verifyBankBtn = document.getElementById('verifyBankBtn')
  const bankAccountNameFields = document.getElementById('bankAccountNameFields')
  const accountNumberInput = document.getElementById('accountNumber')

  const renderBankSearchResults = () => {
    const searchTerm = bankSearch.value.trim().toLowerCase()
    const matches = searchTerm
      ? localBankOptions.filter(bank => bank.toLowerCase().includes(searchTerm)).slice(0, 8)
      : []
    bankSearchResults.innerHTML = matches.length
      ? matches.map(bank => `<button type="button" class="bank-search-result" data-bank="${bank}">${bank}</button>`).join('')
      : searchTerm ? '<small>No matching bank found</small>' : ''
    bankSearchResults.querySelectorAll('.bank-search-result').forEach(result => {
      result.onclick = () => {
        bankSelect.value = result.dataset.bank
        bankSearch.value = result.dataset.bank
        bankSearchResults.innerHTML = ''
      }
    })
  }

  bankSearch.oninput = () => {
    const searchTerm = bankSearch.value.trim().toLowerCase()
    const selectedBank = bankSelect.value
    const matches = localBankOptions.filter(bank => bank.toLowerCase().includes(searchTerm))
    bankSelect.innerHTML = `<option value="">${matches.length ? 'Select your bank' : 'No matching bank'}</option>${matches.map(bank => `<option value="${bank}">${bank}</option>`).join('')}`
    if (matches.includes(selectedBank)) bankSelect.value = selectedBank
    renderBankSearchResults()
  }

  destinationSelect.onchange = () => {
    const isBankTransfer = destinationSelect.value === 'bank'
    walletRecipientFields.style.display = isBankTransfer ? 'none' : 'block'
    bankRecipientFields.style.display = isBankTransfer ? 'block' : 'none'
    transferHint.textContent = isBankTransfer
      ? 'Send directly to any Nigerian bank account.'
      : 'The recipient must have an OGXpay account.'
    if (isBankTransfer) setTimeout(() => bankSearch.focus(), 0)
  }

  verifyBankBtn.onclick = async () => {
    const bank = bankSelect.value
    const accountNumber = accountNumberInput.value.trim()
    if (!bank || !/^\d{10}$/.test(accountNumber)) {
      return alert('Select a bank and enter a valid 10-digit account number ❌')
    }
    verifyBankBtn.disabled = true
    verifyBankBtn.textContent = 'Verifying...'
    const status = document.getElementById('bankVerificationStatus')
    try {
      const response = await fetch(`/api/user/bank-account-lookup?bank=${encodeURIComponent(bank)}&accountNumber=${encodeURIComponent(accountNumber)}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('ogx_token')}` }
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Account name could not be verified')
      document.getElementById('accountName').value = data.accountName
      status.textContent = `Name verified from ${data.bank} directory`
      status.style.color = '#7ef0b0'
      bankAccountNameFields.style.display = 'block'
    } catch (error) {
      bankAccountNameFields.style.display = 'block'
      document.getElementById('accountName').value = ''
      status.textContent = error.message
      status.style.color = '#ff8a8a'
    } finally {
      verifyBankBtn.disabled = false
      verifyBankBtn.textContent = 'Verify account'
    }
  }
  accountNumberInput.oninput = () => {
    if (accountNumberInput.value.trim().length === 10) verifyBankBtn.click()
  }

  document.getElementById('continueRecipientBtn').onclick = async () => {
    const isBankTransfer = destinationSelect.value === 'bank'
    const receiver = isBankTransfer
      ? document.getElementById('accountName').value.trim()
      : document.getElementById('receiverName').value.trim()
    if (isBankTransfer) {
      const bank = document.getElementById('bankName').value
      const accountNumber = document.getElementById('accountNumber').value.trim()
      if (!bank || !/^\d{10}$/.test(accountNumber) || !receiver) {
        return alert('Verify the bank account and confirm the account name ❌')
      }
      showTransferAmount(receiver, {
        destination: 'Local bank account',
        bank,
        accountNumber
      })
      return
    }
    if (!receiver) return alert('Enter an OGXpay username, phone, or email ❌')
    const button = document.getElementById('continueRecipientBtn')
    button.disabled = true
    button.textContent = 'Checking recipient...'
    try {
      const response = await fetch(`/api/user/lookup?identifier=${encodeURIComponent(receiver)}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('ogx_token')}` }
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Recipient lookup failed')
      showTransferAmount(data.user.fullName, { destination: 'OGXpay user', recipient: receiver })
    } catch (error) {
      alert(`${error.message} ❌`)
      button.disabled = false
      button.textContent = 'Continue'
    }
  }
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backBtnAlt').onclick = showDashboard
}

function showTransferAmount(receiver, transferDetails) {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Transfer amount</h2>
      </div>
      <div class="wallet-card premium">
        <small style="color:#a7b3c4;">Sending to</small>
        <strong style="display:block;margin-top:8px;font-size:17px;">${receiver}</strong>
        <small style="display:block;margin-top:6px;color:#a7b3c4;">${transferDetails.bank || 'OGXpay user'}</small>
      </div>
      <div class="exchange-panel" style="margin-top:16px;">
        <label class="field-label" for="transferAmount">Amount to send</label>
        <input id="transferAmount" class="input" type="number" min="100" step="100" placeholder="Enter amount" autofocus />
      </div>
      <button id="continueAmountBtn" class="primary-btn" style="margin-top:20px">Continue</button>
      <button id="backBtnAlt" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  const continueAmountBtn = document.getElementById('continueAmountBtn')
  continueAmountBtn.onclick = () => {
    const amount = Number(document.getElementById('transferAmount').value)
    if (!amount || amount <= 0) return alert('Enter a valid amount ❌')
    if (amount > balance) return alert('Insufficient balance ❌')
    showPaymentConfirmation(receiver, amount, transferDetails)
  }
  document.getElementById('backBtn').onclick = showTransfer
  document.getElementById('backBtnAlt').onclick = showTransfer
}

function showRecurringTransfer(receiver, amount) {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Schedule Transfer</h2>
      </div>

      <div class="exchange-panel">
        <label class="field-label">Recipient</label>
        <input id="recurringReceiver" class="input" value="${receiver}" />

        <label class="field-label">Amount</label>
        <input id="recurringAmount" class="input" type="number" value="${amount}" />

        <label class="field-label">Frequency</label>
        <select id="recurringFrequency" class="input currency-select">
          <option value="Weekly">Weekly</option>
          <option value="Monthly" selected>Monthly</option>
          <option value="Quarterly">Quarterly</option>
        </select>

        <label class="field-label">Next run</label>
        <input id="recurringDate" class="input" type="date" value="${new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)}" />
      </div>

      <button id="saveRecurringBtn" class="primary-btn" style="margin-top:20px">Save Recurring Transfer</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showTransfer
  document.getElementById('backHomeBtn').onclick = showTransfer
  document.getElementById('saveRecurringBtn').onclick = () => {
    const name = document.getElementById('recurringReceiver').value.trim()
    const scheduledAmount = Number(document.getElementById('recurringAmount').value)
    const frequency = document.getElementById('recurringFrequency').value
    const dateValue = document.getElementById('recurringDate').value

    if (!name || !scheduledAmount || scheduledAmount <= 0) {
      return alert('Enter valid transfer details ❌')
    }
    if (scheduledAmount > balance) {
      return alert('Insufficient balance for this recurring transfer ❌')
    }

    recurringTransfers.unshift({
      id: Date.now(),
      name,
      amount: scheduledAmount,
      frequency,
      nextRun: dateValue ? new Date(`${dateValue}T09:00:00`).toLocaleDateString() : 'Next cycle'
    })
    saveRecurringTransfers()
    alert(`Recurring transfer saved ✅\n${name} • ${frequency} • ${formatMoney(scheduledAmount)}`)
    showDashboard()
  }
}

function showPaymentConfirmation(receiver, amount, transferDetails = {}) {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Confirm Payment</h2>
      </div>
      <div class="confirmation-card">
        <div class="confirmation-head">
          <span class="recipient-badge">👤</span>
          <div>
            <small>Sending to</small>
            <strong>${receiver}</strong>
          </div>
        </div>
        <div class="amount-box">
          <small>Amount</small>
          <h3>${formatMoney(amount)}</h3>
        </div>
        <div class="detail-row">
          <span>Wallet</span>
          <strong>Naira Wallet</strong>
        </div>
        <div class="detail-row">
          <span>Destination</span>
          <strong>${transferDetails.destination || 'OGXpay user'}</strong>
        </div>
        ${transferDetails.bank ? `
          <div class="detail-row">
            <span>Bank account</span>
            <strong>${transferDetails.bank} • ${transferDetails.accountNumber}</strong>
          </div>
        ` : ''}
        <div class="detail-row">
          <span>Fee</span>
          <strong>₦0.00</strong>
        </div>
        <div class="detail-row">
          <span>Available</span>
          <strong>${formatMoney(balance)}</strong>
        </div>
      </div>
      <button id="confirmPaymentBtn" class="primary-btn" style="margin-top:20px">Confirm Transfer</button>
      <button id="cancelPaymentBtn" class="outline-btn" style="margin-top:12px">Cancel</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('cancelPaymentBtn').onclick = showTransfer
  document.getElementById('confirmPaymentBtn').onclick = () => {
    balance -= amount
    saveBalance()
    addTransaction(`Transfer to ${receiver}`, amount, 'debit')
    showPaymentSuccess(receiver, amount)
  }
}

function showPaymentSuccess(receiver, amount) {
  app.innerHTML = `
    <div class="mobile-app success-page">
      <div class="success-card">
        <div class="success-check">✓</div>
        <h2>Payment sent</h2>
        <p>You sent ${formatMoney(amount)} to ${receiver}</p>
        <div class="reference-box">
          <small>Reference</small>
          <strong>OGX-${Math.floor(Math.random() * 900000 + 100000)}</strong>
        </div>
      </div>
      <button id="doneBtn" class="primary-btn" style="margin-top:18px">Back to Home</button>
    </div>
  `
  document.getElementById('doneBtn').onclick = showDashboard
}

async function showScan() {
  app.innerHTML = `
    <div class="mobile-app scan-page">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Scan to Pay</h2>
      </div>
      <div class="scanner-panel">
        <video id="cameraPreview" class="scanner-video" autoplay playsinline muted></video>
        <div id="scannerStatus" class="scanner-status">Opening camera...</div>
      </div>
      <button id="backBtnAlt" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  let cameraStream = null
  let scanTimer = null
  const closeScanner = () => {
    if (scanTimer) clearInterval(scanTimer)
    cameraStream?.getTracks().forEach(track => track.stop())
  }
  const goBack = () => {
    closeScanner()
    showDashboard()
  }
  document.getElementById('backBtn').onclick = goBack
  document.getElementById('backBtnAlt').onclick = goBack

  const video = document.getElementById('cameraPreview')
  const status = document.getElementById('scannerStatus')
  if (!navigator.mediaDevices?.getUserMedia) {
    status.textContent = 'Camera access is not supported on this device.'
    return
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
    video.srcObject = cameraStream
    status.textContent = 'Point your camera at a QR code.'
    if (!('BarcodeDetector' in window)) {
      status.textContent = 'Camera is open. QR scanning is not supported in this browser.'
      return
    }
    const detector = new BarcodeDetector({ formats: ['qr_code'] })
    scanTimer = setInterval(async () => {
      if (video.readyState < 2) return
      const codes = await detector.detect(video).catch(() => [])
      if (!codes.length) return
      const value = codes[0].rawValue
      closeScanner()
      status.textContent = `QR code found: ${value}`
      alert(`QR code scanned ✅\n${value}`)
    }, 500)
  } catch (error) {
    status.textContent = error.name === 'NotAllowedError'
      ? 'Camera permission was denied. Allow camera access and try again.'
      : 'Unable to open the device camera.'
  }
}

function showBills() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Pay Bills</h2>
      </div>
      <div class="exchange-panel">
        <label class="field-label">Service</label>
        <select id="billType" class="input currency-select">
          <option value="Electricity">Electricity</option>
          <option value="Internet">Internet</option>
          <option value="Water">Water</option>
          <option value="TV">TV</option>
        </select>

        <label class="field-label">Account number</label>
        <input id="billAccount" class="input" placeholder="Enter account number" />

        <label class="field-label">Bill amount</label>
        <input id="billAmount" class="input" type="number" min="1" placeholder="Enter amount" />
      </div>
      <button id="payBillBtn" class="primary-btn" style="margin-top:20px">Pay Bill</button>
      <button id="backBtnAlt" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `
  document.getElementById('payBillBtn').onclick = () => {
    const billType = document.getElementById('billType').value
    const account = document.getElementById('billAccount').value.trim()
    const amount = Number(document.getElementById('billAmount').value)

    if (!account) return alert('Enter account number ❌')
    if (!amount || amount <= 0) return alert('Enter a valid amount ❌')
    if (amount > balance) return alert('Insufficient balance ❌')

    balance -= amount
    saveBalance()
    addTransaction(`Bill Payment: ${billType}`, amount, 'debit')
    alert(`${billType} bill paid successfully ✅\n${formatMoney(amount)} deducted from wallet`)
    showDashboard()
  }
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backBtnAlt').onclick = showDashboard
}

function showUtilityPayment(title, fieldLabel, placeholder, transactionLabel, extraMarkup = '') {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>${title}</h2>
      </div>
      <div class="exchange-panel">
        ${extraMarkup}
        <label class="field-label" for="serviceAccount">${fieldLabel}</label>
        <input id="serviceAccount" class="input" placeholder="${placeholder}" />
        <label class="field-label" for="serviceAmount">Amount</label>
        <input id="serviceAmount" class="input" type="number" min="1" placeholder="Enter amount" />
      </div>
      <button id="payServiceBtn" class="primary-btn" style="margin-top:20px">Pay Now</button>
      <button id="backBtnAlt" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('payServiceBtn').onclick = () => {
    const account = document.getElementById('serviceAccount').value.trim()
    const amount = Number(document.getElementById('serviceAmount').value)
    if (!account) return alert(`Enter ${fieldLabel.toLowerCase()} ❌`)
    if (!amount || amount <= 0) return alert('Enter a valid amount ❌')
    if (amount > balance) return alert('Insufficient balance ❌')

    balance -= amount
    saveBalance()
    addTransaction(`${transactionLabel}: ${account}`, amount, 'debit')
    alert(`${title} payment successful ✅\n${formatMoney(amount)} deducted from wallet`)
    showDashboard()
  }
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backBtnAlt').onclick = showDashboard
}

function showTvSubscription() {
  showUtilityPayment('TV Subscription', 'Smartcard or IUC number', 'Enter decoder number', 'TV Subscription', `
    <label class="field-label" for="tvProvider">TV provider</label>
    <select id="tvProvider" class="input currency-select">
      <option>DStv</option>
      <option>GOtv</option>
      <option>Startimes</option>
    </select>
  `)
}

function showElectricityPayment() {
  showUtilityPayment('Electricity', 'Meter number', 'Enter meter number', 'Electricity', `
    <label class="field-label" for="electricityProvider">Electricity provider</label>
    <select id="electricityProvider" class="input currency-select">
      <option>IKEDC</option>
      <option>EKEDC</option>
      <option>IBEDC</option>
      <option>Other provider</option>
    </select>
  `)
}

function showBetting() {
  showUtilityPayment('Betting', 'Betting account ID', 'Enter your betting ID', 'Betting wallet', `
    <label class="field-label" for="bettingProvider">Betting provider</label>
    <select id="bettingProvider" class="input currency-select">
      <option>Bet9ja</option>
      <option>SportyBet</option>
      <option>1xBet</option>
      <option>Betway</option>
    </select>
  `)
}

function showGiftCard() {
  showUtilityPayment('Gift Card', 'Recipient email or phone', 'Enter recipient details', 'Gift Card', `
    <label class="field-label" for="giftCardBrand">Gift card brand</label>
    <select id="giftCardBrand" class="input currency-select">
      <option>Amazon</option>
      <option>Apple</option>
      <option>Google Play</option>
      <option>Netflix</option>
    </select>
  `)
}

function showProfile() {
  const pendingProfileUpdate = applyPendingProfileUpdate()
  let personalDetailsVisible = false
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Profile</h2>
      </div>
      <div class="wallet-card profile-card">
        <div class="profile-avatar">👤</div>
        <div id="personalDetails" style="display:none;">
          <h3>${currentUser.fullName}</h3>
          <p>${currentUser.email}</p>
          <div class="profile-info">
            <p><strong>Phone:</strong> ${currentUser.phone}</p>
            <p><strong>Account Type:</strong> Premium User</p>
            <p><strong>Wallet ID:</strong> OGX-204857</p>
            <p><strong>Status:</strong> Verified ✅</p>
          </div>
        </div>
        <button id="personalDetailsBtn" class="outline-btn" style="margin-top:12px">Show personal details</button>
      </div>
      ${pendingProfileUpdate ? `
        <div class="notice-card visible" style="margin-top:16px;">
          <div>
            <small>Profile update pending</small>
            <strong>Your changes will apply after 24 hours.</strong>
          </div>
        </div>
      ` : ''}
      <div class="section-title" style="margin-top:20px;"><h2>Profile</h2></div>
      <div class="security-list profile-menu">
        ${currentUser.role === 'admin' ? '<button id="adminDashboardBtn" class="security-row admin-row" type="button"><span>Admin dashboard</span><strong>›</strong></button>' : ''}
        <button id="settlementBtn" class="security-row" type="button"><span>Instant bank settlement account</span><strong>›</strong></button>
        <button id="accountSecurityBtn" class="security-row" type="button"><span>Account security</span><strong>›</strong></button>
        <button id="moneyInsightsBtn" class="security-row" type="button"><span>Money insights</span><strong>›</strong></button>
        <button id="appearanceBtn" class="security-row" type="button"><span>Appearance</span><strong>›</strong></button>
        <button id="leaderboardBtn" class="security-row" type="button"><span>Leaderboard</span><strong>›</strong></button>
        <button id="customerSupportBtn" class="security-row" type="button"><span>Customer support</span><strong>›</strong></button>
        <button id="referEarnBtn" class="security-row" type="button"><span>Refer & Earn</span><strong>›</strong></button>
        <button id="aboutOgxpayBtn" class="security-row" type="button"><span>About OGXpay</span><strong>›</strong></button>
        <button id="logoutProfileBtn" class="security-row" type="button" style="color:#ff8a8a;"><span>Logout</span><strong>›</strong></button>
      </div>
      <button id="editProfileBtn" class="primary-btn" style="margin-top:20px">Edit Profile</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back to Dashboard</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('editProfileBtn').onclick = showEditProfile
  const adminDashboardBtn = document.getElementById('adminDashboardBtn')
  if (adminDashboardBtn) adminDashboardBtn.onclick = () => window.location.assign('/admin/login')
  document.getElementById('personalDetailsBtn').onclick = () => {
    personalDetailsVisible = !personalDetailsVisible
    document.getElementById('personalDetails').style.display = personalDetailsVisible ? 'block' : 'none'
    document.getElementById('personalDetailsBtn').textContent = personalDetailsVisible ? 'Hide personal details' : 'Show personal details'
  }
  document.getElementById('settlementBtn').onclick = showCashoutMethods
  document.getElementById('accountSecurityBtn').onclick = showSecurityCenter
  document.getElementById('moneyInsightsBtn').onclick = showSpendingAnalytics
  document.getElementById('appearanceBtn').onclick = showSettings
  document.getElementById('leaderboardBtn').onclick = showLoyaltyTiers
  document.getElementById('customerSupportBtn').onclick = showSupportCenter
  document.getElementById('referEarnBtn').onclick = showReferralProgram
  document.getElementById('aboutOgxpayBtn').onclick = () => alert('OGXpay\n\nSimple, secure tools for moving and managing your money.')
  document.getElementById('logoutProfileBtn').onclick = () => {
    localStorage.setItem('ogx_onboarding', 'false')
    localStorage.removeItem('ogx_token')
    showLogin()
  }
}

function showEditProfile() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Edit Profile</h2>
      </div>

      <div class="exchange-panel">
        <label class="field-label">Full name</label>
        <input id="editFullName" class="input" value="${currentUser.fullName || ''}" />

        <label class="field-label">Email</label>
        <input id="editEmail" class="input" type="email" value="${currentUser.email || ''}" />

        <label class="field-label">Phone</label>
        <input id="editPhone" class="input" value="${currentUser.phone || ''}" />
      </div>

      <button id="saveProfileBtn" class="primary-btn" style="margin-top:20px">Save Changes</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showProfile
  document.getElementById('backHomeBtn').onclick = showProfile
  document.getElementById('saveProfileBtn').onclick = () => {
    const fullName = document.getElementById('editFullName').value.trim()
    const email = document.getElementById('editEmail').value.trim()
    const phone = document.getElementById('editPhone').value.trim()

    if (!fullName || !email || !phone) {
      alert('Please complete all profile fields ❌')
      return
    }

    const requestedAt = new Date()
    localStorage.setItem('ogx_pending_profile_update', JSON.stringify({
      changes: { fullName, email, phone },
      requestedAt: requestedAt.toISOString(),
      availableAt: new Date(requestedAt.getTime() + 24 * 60 * 60 * 1000).toISOString()
    }))
    alert('Profile changes submitted. They will take effect in 24 hours ✅')
    showProfile()
  }
}

function showTransactions(filter = 'all') {
  const filtered = transactions.filter(tx => {
    if (filter === 'all') return true
    return tx.type === filter
  })

  const items = filtered.length
    ? filtered.map(tx => `
        <div class="tx-item">
          <div>
            <strong>${tx.title}</strong><br>
            <small>${tx.date}</small>
          </div>
          <span class="${tx.type === 'credit' ? 'tx-plus' : 'tx-minus'}">
            ${tx.type === 'credit' ? '+' : '-'}${formatMoney(tx.amount)}
          </span>
        </div>
      `).join('')
    : '<p class="empty-state">No transactions yet</p>'

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Transactions</h2>
      </div>
      <div class="filter-row">
        <button class="filter-btn ${filter === 'all' ? 'active' : ''}" data-filter="all">All</button>
        <button class="filter-btn ${filter === 'credit' ? 'active' : ''}" data-filter="credit">Credit</button>
        <button class="filter-btn ${filter === 'debit' ? 'active' : ''}" data-filter="debit">Debit</button>
      </div>
      <div class="wallet-card transaction-panel">
        ${items}
      </div>
      <button id="backHomeBtn" class="primary-btn" style="margin-top:20px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.querySelectorAll('.filter-btn').forEach(button => {
    button.onclick = () => showTransactions(button.dataset.filter)
  })
}

// Feature 1: Spending Analytics
function showSpendingAnalytics() {
  const categories = Object.entries(spendingAnalytics.byCategory)
  const totalSpent = categories.reduce((sum, [, amount]) => sum + amount, 0)
  
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Spending Analytics</h2>
      </div>
      
      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>Total Spent This Month</span>
          <span class="status">📊</span>
        </div>
        <h1>${formatMoney(totalSpent)}</h1>
        <p>Across ${categories.length} categories</p>
      </div>
      
      <div class="section-title"><h2>By Category</h2></div>
      <div class="security-list">
        ${categories.map(([cat, amount]) => `
          <div class="security-row">
            <div>
              <strong>${cat}</strong>
              <small>${((amount/totalSpent)*100).toFixed(0)}% of spending</small>
            </div>
            <strong>${formatMoney(amount)}</strong>
          </div>
        `).join('')}
      </div>
      
      <button id="backHomeBtn" class="primary-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Feature 2: Bill Reminders
function showBillReminders() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Bill Reminders</h2>
      </div>
      
      <div class="notification-list">
        ${billReminders.map(bill => `
          <div class="notification-item">
            <div class="notif-icon payment">📋</div>
            <div class="notif-body">
              <strong>${bill.title}</strong>
              <p>${formatMoney(bill.amount)} due on ${bill.dueDate}</p>
              <small><span class="status-pill ${bill.status === 'Urgent' ? 'warning' : 'success'}">${bill.status}</span></small>
            </div>
          </div>
        `).join('')}
      </div>
      
      <button class="primary-btn" style="margin-top:20px" onclick="alert('Bill payment initiated ✅')">Pay Selected Bills</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Feature 3: Referral Program
function showReferralProgram() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Refer & Earn</h2>
      </div>
      
      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>Total Earnings</span>
          <span>💰</span>
        </div>
        <h1>${formatMoney(referralData.earnings)}</h1>
        <p>From ${referralData.friendsCount} active referrals</p>
      </div>
      
      <div class="section-title"><h2>Your Referral Code</h2></div>
      <div class="wallet-card" style="text-align:center;">
        <p style="color:#a7b3c4;margin-bottom:8px;">Share this code with friends</p>
        <h3 style="font-family:monospace;letter-spacing:3px;">${referralData.code}</h3>
        <button class="primary-btn" style="margin-top:12px" onclick="alert('Code copied! ✅')">Copy Code</button>
      </div>
      
      <div class="section-title"><h2>Your Referrals</h2></div>
      <div class="security-list">
        ${referralData.invites.map(invite => `
          <div class="security-row">
            <div>
              <strong>${invite.name}</strong>
              <small>${invite.status}</small>
            </div>
            <strong>${formatMoney(invite.earned)}</strong>
          </div>
        `).join('')}
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Feature 4: Payment Links
function showPaymentLinks() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Payment Links</h2>
      </div>
      
      <button class="primary-btn" style="margin-bottom:16px" onclick="alert('Creating new payment link... 🔗')">+ Create Link</button>
      
      <div class="notification-list">
        ${paymentLinks.map(link => `
          <div class="notification-item">
            <div class="notif-icon payment">🔗</div>
            <div class="notif-body">
              <strong>${link.purpose}</strong>
              <p>${formatMoney(link.amount)} • ${link.status}</p>
              <small style="font-family:monospace;color:#7ef0b0;">${link.link}</small>
            </div>
          </div>
        `).join('')}
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Feature 5: Transaction Export
function showTransactionExport() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Export Transactions</h2>
      </div>
      
      <div class="wallet-card premium">
        <p style="margin-bottom:16px;color:#a7b3c4;">Download your transaction history in any format</p>
        <button class="primary-btn" style="margin-bottom:10px" onclick="alert('Exporting as PDF... 📄')">📄 Export as PDF</button>
        <button class="primary-btn" style="margin-bottom:10px" onclick="alert('Exporting as CSV... 📊')">📊 Export as CSV</button>
        <button class="primary-btn" onclick="alert('Exporting as Excel... 📈')">📈 Export as Excel</button>
      </div>
      
      <div class="section-title"><h2>Select Date Range</h2></div>
      <div class="exchange-panel">
        <label class="field-label">From</label>
        <input id="exportFromDate" class="input" type="date" value="2026-08-01" />
        <label class="field-label">To</label>
        <input id="exportToDate" class="input" type="date" value="2026-08-18" />
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Feature 6: Quick Loan/Credit
function showQuickLoan() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Quick Loan</h2>
      </div>
      
      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>Available Credit</span>
          <span>💳</span>
        </div>
        <h1>${formatMoney(500000)}</h1>
        <p>Get instant cash with flexible repayment</p>
      </div>
      
      <div class="section-title"><h2>Active Loans</h2></div>
      <div class="security-list">
        ${loanRequests.map(loan => `
          <div class="security-row">
            <div>
              <strong>${formatMoney(loan.amount)}</strong>
              <small>${loan.term} at ${loan.rate}% • ${loan.status}</small>
            </div>
            <span class="status-pill ${loan.status === 'Approved' ? 'success' : 'warning'}">${loan.status}</span>
          </div>
        `).join('')}
      </div>
      
      <button class="primary-btn" style="margin-top:20px" onclick="alert('Apply for new loan... 📋')">+ Apply for Loan</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Feature 8: Cashout Methods
function showCashoutMethods() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Cashout Methods</h2>
      </div>
      
      <button id="addBankBtn" class="primary-btn" style="margin-bottom:16px">+ Add Bank Account</button>
      
      <div class="section-title"><h2>Your Accounts</h2></div>
      <div class="security-list">
        ${cashoutMethods.length > 0 ? cashoutMethods.map((method, index) => `
          <div class="security-row">
            <div>
              <strong>${method.bank}</strong>
              <small>${method.account} • ${method.holderName}</small>
              <small style="color:#a7b3c4;display:block;margin-top:4px;">${method.accountType || 'Savings'}</small>
            </div>
            <div style="display:flex;gap:8px;flex-direction:column;align-items:flex-end;">
              <span class="status-pill ${method.default ? 'success' : 'warning'}" style="white-space:nowrap;">${method.default ? 'Default' : 'Active'}</span>
              <button id="deleteBtn${index}" class="text-btn" style="color:#ff8a8a;font-size:11px;padding:4px 0;">Remove</button>
            </div>
          </div>
        `).join('') : '<p style="color:#a7b3c4;text-align:center;padding:20px;">No bank accounts added yet</p>'}
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  document.getElementById('addBankBtn').onclick = showAddBankAccount
  
  cashoutMethods.forEach((method, index) => {
    const deleteBtn = document.getElementById(`deleteBtn${index}`)
    if (deleteBtn) {
      deleteBtn.onclick = () => {
        if (window.confirm('Remove this bank account?')) {
          cashoutMethods.splice(index, 1)
          saveCashoutMethods()
          recordAccountActivity('Bank account removed', cashoutMethods.length + ' account(s) remaining', 'Updated')
          showCashoutMethods()
        }
      }
    }
  })
}

function showAddBankAccount() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Add Bank Account</h2>
      </div>
      
      <div class="wallet-card premium" style="margin-bottom:16px;">
        <p style="color:#a7b3c4;font-size:13px;">Link your bank account for instant cashouts</p>
      </div>
      
      <div class="exchange-panel">
        <label class="field-label">Bank Name *</label>
        <select id="bankName" class="input currency-select">
          <option value="">Select a bank</option>
          ${localBankOptions.map(bank => `<option value="${bank}">${bank}</option>`).join('')}
          <option value="other">Other Bank</option>
        </select>
        
        <label class="field-label">Account Number *</label>
        <input id="accountNumber" class="input" type="text" placeholder="10-digit account number" maxlength="10" />
        
        <label class="field-label">Account Holder Name *</label>
        <input id="accountHolder" class="input" type="text" placeholder="Name on bank account" value="${currentUser.fullName}" />
        
        <label class="field-label">Account Type *</label>
        <select id="accountType" class="input currency-select">
          <option value="Savings">Savings Account</option>
          <option value="Checking">Checking Account</option>
          <option value="Current">Current Account</option>
        </select>
        
        <label class="field-label">Bank Code (Optional)</label>
        <input id="bankCode" class="input" type="text" placeholder="3-digit bank code" maxlength="3" />
        
        <div style="display:flex;gap:12px;align-items:center;padding:12px;background:rgba(24,224,111,0.08);border-radius:12px;margin-top:12px;">
          <input id="setDefault" type="checkbox" style="width:18px;height:18px;cursor:pointer;" />
          <label for="setDefault" style="flex:1;cursor:pointer;color:#d8e2f0;">Set as default account</label>
        </div>
      </div>
      
      <button id="addAccountBtn" class="primary-btn" style="margin-top:20px">Add Account</button>
      <button id="backBtnAlt" class="outline-btn" style="margin-top:12px">Cancel</button>
    </div>
  `
  
  document.getElementById('backBtn').onclick = showCashoutMethods
  document.getElementById('backBtnAlt').onclick = showCashoutMethods
  
  document.getElementById('addAccountBtn').onclick = () => {
    const bankName = document.getElementById('bankName').value.trim()
    const accountNumber = document.getElementById('accountNumber').value.trim()
    const accountHolder = document.getElementById('accountHolder').value.trim()
    const accountType = document.getElementById('accountType').value
    const bankCode = document.getElementById('bankCode').value.trim()
    const setDefault = document.getElementById('setDefault').checked
    
    // Validation
    if (!bankName) return alert('Please select a bank ❌')
    if (!accountNumber || accountNumber.length !== 10 || Number.isNaN(Number(accountNumber))) {
      return alert('Account number must be 10 digits ❌')
    }
    if (!accountHolder) return alert('Please enter account holder name ❌')
    
    // Check if account already exists
    if (cashoutMethods.some(m => m.account === accountNumber)) {
      return alert('This account is already added ❌')
    }
    
    // Add new account
    const newAccount = {
      id: Date.now(),
      bank: bankName,
      account: accountNumber,
      holderName: accountHolder,
      accountType: accountType,
      bankCode: bankCode,
      default: setDefault,
      dateAdded: new Date().toLocaleDateString(),
      status: 'Pending Verification'
    }
    
    // If setting as default, unset other defaults
    if (setDefault) {
      cashoutMethods.forEach(m => m.default = false)
    }
    
    cashoutMethods.unshift(newAccount)
    saveCashoutMethods()
    recordAccountActivity('Bank account added', `${bankName} • ${accountNumber}`, 'Pending')
    
    alert(`Bank account added successfully ✅\n${bankName}\nAccount: ${accountNumber}\n\nPending verification...`)
    showCashoutMethods()
  }
}

// Feature 9: Spending Limits
function showSpendingLimits() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Spending Limits</h2>
      </div>
      
      <div class="section-title"><h2>Daily Limit</h2></div>
      <div class="wallet-card">
        <div class="detail-row" style="padding:12px 0;">
          <span>${formatMoney(spendingLimits.daily.spent)}</span>
          <strong>of ${formatMoney(spendingLimits.daily.limit)}</strong>
        </div>
        <div class="progress-bar" style="margin-top:8px;">
          <div class="progress-fill" style="width:${(spendingLimits.daily.spent/spendingLimits.daily.limit)*100}%;background:#18e06f;"></div>
        </div>
      </div>
      
      <div class="section-title"><h2>Weekly Limit</h2></div>
      <div class="wallet-card">
        <div class="detail-row" style="padding:12px 0;">
          <span>${formatMoney(spendingLimits.weekly.spent)}</span>
          <strong>of ${formatMoney(spendingLimits.weekly.limit)}</strong>
        </div>
        <div class="progress-bar" style="margin-top:8px;">
          <div class="progress-fill" style="width:${(spendingLimits.weekly.spent/spendingLimits.weekly.limit)*100}%;background:#56d5ff;"></div>
        </div>
      </div>
      
      <div class="section-title"><h2>Monthly Limit</h2></div>
      <div class="wallet-card">
        <div class="detail-row" style="padding:12px 0;">
          <span>${formatMoney(spendingLimits.monthly.spent)}</span>
          <strong>of ${formatMoney(spendingLimits.monthly.limit)}</strong>
        </div>
        <div class="progress-bar" style="margin-top:8px;">
          <div class="progress-fill" style="width:${(spendingLimits.monthly.spent/spendingLimits.monthly.limit)*100}%;background:#f7c948;"></div>
        </div>
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Feature 10: Achievement Badges
function showAchievements() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Achievements</h2>
      </div>
      
      <div class="notification-list">
        ${achievements.map(badge => `
          <div class="notification-item" style="opacity:${badge.earned ? '1' : '0.6'}">
            <div style="font-size:32px;">${badge.icon}</div>
            <div class="notif-body">
              <strong>${badge.title}</strong>
              <p>${badge.description}</p>
              <small>${badge.earned ? '✓ Earned on ' + badge.date : 'Progress: ' + badge.progress}</small>
            </div>
          </div>
        `).join('')}
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Feature 11: Loyalty Tiers
function showLoyaltyTiers() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Loyalty Tier</h2>
      </div>
      
      <div class="wallet-card premium">
        <div style="text-align:center;padding:20px 0;">
          <h1 style="font-size:48px;margin-bottom:12px;">⭐</h1>
          <h2>${loyaltyTier.tier}</h2>
          <p style="color:#a7b3c4;margin-top:8px;">You have ${loyaltyTier.points} points</p>
        </div>
      </div>
      
      <div class="section-title"><h2>Progress to ${loyaltyTier.nextTier}</h2></div>
      <div class="wallet-card">
        <div class="progress-bar">
          <div class="progress-fill" style="width:${(loyaltyTier.points/(loyaltyTier.points+loyaltyTier.pointsToNextTier))*100}%;background:#f7c948;"></div>
        </div>
        <p style="text-align:center;margin-top:8px;color:#a7b3c4;font-size:13px;">${loyaltyTier.pointsToNextTier} points needed</p>
      </div>
      
      <div class="section-title"><h2>${loyaltyTier.tier} Benefits</h2></div>
      <div class="security-list">
        ${loyaltyTier.benefits.map(benefit => `
          <div class="security-row">
            <div>
              <strong>✓ ${benefit}</strong>
            </div>
          </div>
        `).join('')}
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Feature 12: Transaction Search/Filter
function showTransactionSearch() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Search Transactions</h2>
      </div>
      
      <div class="exchange-panel">
        <label class="field-label">Search</label>
        <input id="searchTx" class="input" placeholder="Search by name or amount..." />
        
        <label class="field-label">Filter by type</label>
        <select id="txTypeFilter" class="input currency-select">
          <option value="">All</option>
          <option value="credit">Received (+)</option>
          <option value="debit">Sent (-)</option>
        </select>
        
        <label class="field-label">Date range</label>
        <input id="searchFromDate" class="input" type="date" value="2026-08-01" />
        <input id="searchToDate" class="input" type="date" value="2026-08-18" />
      </div>
      
      <div class="tx-list" style="margin-top:20px;">
        ${transactions.slice(0, 5).map(tx => `
          <div class="tx-item">
            <div>
              <strong>${tx.title}</strong>
              <small>${tx.date}</small>
            </div>
            <span class="${tx.type === 'credit' ? 'tx-plus' : 'tx-minus'}">
              ${tx.type === 'credit' ? '+' : '-'}${formatMoney(tx.amount)}
            </span>
          </div>
        `).join('')}
      </div>
      
      <button class="primary-btn" style="margin-top:20px" onclick="alert('Searching... 🔍')">Search</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Feature 13: Favorites
function showFavorites() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Favorites</h2>
      </div>
      
      <button class="primary-btn" style="margin-bottom:16px" onclick="alert('Adding new favorite... 👤')">+ Add Favorite</button>
      
      <div class="notification-list">
        ${favorites.map(fav => `
          <div class="notification-item">
            <div style="font-size:32px;">${fav.avatar}</div>
            <div class="notif-body">
              <strong>${fav.name}</strong>
              <p>${fav.number}</p>
              <button class="text-btn" style="margin-top:6px;" onclick="alert('Sending to ${fav.name}... ✅')">Send Money</button>
            </div>
          </div>
        `).join('')}
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Feature 14: Merchant Offers
function showMerchantOffers() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Exclusive Offers</h2>
      </div>
      
      <div class="notification-list">
        ${merchantOffers.map(offer => `
          <div class="notification-item">
            <div class="notif-icon payment" style="font-size:24px;">🎯</div>
            <div class="notif-body">
              <strong>${offer.merchant}</strong>
              <p style="color:#18e06f;font-weight:600;">${offer.discount}</p>
              <small>${offer.category} • Expires in ${offer.expiresIn}</small>
              <button class="text-btn" style="margin-top:6px;" onclick="alert('Opening ${offer.merchant}... 🏪')">View Offer</button>
            </div>
          </div>
        `).join('')}
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// ============ NEW ADVANCED FEATURES ============

// OTP/2FA Verification Screen
function showOtpVerification(action, amount, callback) {
  const otp = Math.floor(100000 + Math.random() * 900000).toString()
  otpSettings.currentOtp = otp
  otpSettings.otpExpiry = Date.now() + 300000 // 5 minutes
  
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Verify with OTP</h2>
      </div>
      
      <div class="wallet-card premium" style="text-align:center;">
        <p style="color:#a7b3c4;margin-bottom:16px;">We've sent a 6-digit code to your registered phone number ending in 6789</p>
        <p style="color:#7ef0b0;font-weight:600;font-size:18px;">OTP: ${otp}</p>
      </div>
      
      <div class="exchange-panel">
        <label class="field-label">Enter 6-digit OTP</label>
        <input id="otpInput" class="input" type="text" placeholder="000000" maxlength="6" />
        <small style="color:#a7b3c4;display:block;margin-top:8px;">Code expires in <strong id="otpTimer">5:00</strong></small>
      </div>
      
      <button id="verifyOtpBtn" class="primary-btn" style="margin-top:20px">Verify OTP</button>
      <button id="backBtnAlt" class="outline-btn" style="margin-top:12px">Cancel</button>
    </div>
  `
  
  // Timer
  let timeLeft = 300
  const timerInterval = setInterval(() => {
    timeLeft--
    const mins = Math.floor(timeLeft / 60)
    const secs = timeLeft % 60
    document.getElementById('otpTimer').textContent = mins + ':' + (secs < 10 ? '0' : '') + secs
    if (timeLeft <= 0) clearInterval(timerInterval)
  }, 1000)
  
  document.getElementById('backBtn').onclick = () => clearInterval(timerInterval)
  document.getElementById('backBtnAlt').onclick = () => clearInterval(timerInterval)
  
  document.getElementById('verifyOtpBtn').onclick = () => {
    const enteredOtp = document.getElementById('otpInput').value.trim()
    if (enteredOtp !== otp) return alert('Invalid OTP ❌')
    if (Date.now() > otpSettings.otpExpiry) return alert('OTP expired ❌')
    clearInterval(timerInterval)
    callback(true)
  }
}

// Enhanced Add Money with Multiple Methods
function showAddMoneyEnhanced() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Add Money to Wallet</h2>
      </div>
      
      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>Current Balance</span>
          <span class="status">${formatMoney(balance)}</span>
        </div>
      </div>
      
      <div class="section-title"><h2>Select Funding Method</h2></div>
      <div class="notification-list">
        ${fundingMethods.map((method, idx) => `
          <div class="notification-item" id="method${idx}">
            <div style="font-size:32px;">${method.type === 'card' ? '💳' : method.type === 'bank_transfer' ? '🏦' : method.type === 'digital_wallet' ? '📲' : '📱'}</div>
            <div class="notif-body" style="flex:1;">
              <strong>${method.name}</strong>
              <small style="color:#a7b3c4;display:block;margin-top:4px;">Fee: ${method.fees}% • Processing: ${method.processTime || 'N/A'}</small>
            </div>
            <button class="text-btn" data-idx="${idx}">Use</button>
          </div>
        `).join('')}
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  
  document.querySelectorAll('.text-btn').forEach(btn => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.idx)
      const method = fundingMethods[idx]
      if (method.type === 'card') showAddMoneyWithCard(method)
      else if (method.type === 'bank_transfer') showAddMoneyWithBankTransfer(method)
      else if (method.type === 'digital_wallet') showAddMoneyWithDigitalWallet(method)
      else showAddMoneyWithUSSD(method)
    }
  })
}

function showAddMoneyWithCard(method) {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Add Money with Card</h2>
      </div>
      
      <div class="exchange-panel">
        <label class="field-label">Amount</label>
        <input id="cardAmount" class="input" type="number" placeholder="Enter amount" value="10000" />
        
        <small style="color:#a7b3c4;display:block;margin-top:8px;">You will complete payment securely on Paystack. Your card details are never stored by OGXpay.</small>
      </div>
      
      <div style="background:rgba(255,138,138,0.08);padding:12px;border-radius:12px;margin:16px 0;">
        <small style="color:#a7b3c4;">Fee: <strong id="cardFee">₦250.00</strong></small>
      </div>
      
      <button id="proceedCardBtn" class="primary-btn" style="margin-top:20px">Proceed to Payment</button>
      <button id="backBtn2" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `
  
  document.getElementById('cardAmount').oninput = () => {
    const amount = Number(document.getElementById('cardAmount').value)
    const fee = Math.round(amount * (method.fees / 100))
    document.getElementById('cardFee').textContent = formatMoney(fee)
  }
  
  document.getElementById('backBtn').onclick = showAddMoneyEnhanced
  document.getElementById('backBtn2').onclick = showAddMoneyEnhanced
  
  document.getElementById('proceedCardBtn').onclick = async () => {
    const amount = Number(document.getElementById('cardAmount').value)
    if (!amount || amount <= 0) return alert('Enter valid amount ❌')
    const button = document.getElementById('proceedCardBtn')
    button.disabled = true
    button.textContent = 'Opening Paystack...'
    try {
      const response = await fetch('/api/wallet/paystack/initialize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('ogx_token')}`
        },
        body: JSON.stringify({ amount, callbackUrl: window.location.origin })
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Unable to start Paystack payment')
      window.location.assign(data.authorizationUrl)
    } catch (error) {
      alert(`${error.message} ❌`)
      button.disabled = false
      button.textContent = 'Proceed to Payment'
    }
  }
}

function showAddMoneyWithBankTransfer(method) {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Bank Transfer Details</h2>
      </div>
      
      <div class="wallet-card" style="background:linear-gradient(135deg,rgba(24,224,111,0.1),rgba(86,213,255,0.1));border:1px solid rgba(24,224,111,0.2);">
        <small style="color:#a7b3c4;">Account Name</small>
        <strong style="display:block;margin:8px 0;font-size:16px;">OGXpay Wallet Services</strong>
        
        <small style="color:#a7b3c4;">Account Number</small>
        <strong style="display:block;margin:8px 0;font-size:16px;font-family:monospace;letter-spacing:2px;">1234567890</strong>
        
        <small style="color:#a7b3c4;">Bank</small>
        <strong style="display:block;margin:8px 0;">Zenith Bank PLC</strong>
        
        <button class="primary-btn" style="margin-top:12px;" onclick="alert('Account details copied ✅')">Copy Details</button>
      </div>
      
      <div class="exchange-panel">
        <label class="field-label">Amount to Transfer</label>
        <input id="transferAmount" class="input" type="number" placeholder="Enter amount" value="50000" />
        
        <small style="color:#a7b3c4;display:block;margin:12px 0;">Your transfer reference: <strong>OGX${Math.random().toString(36).substr(2, 8).toUpperCase()}</strong></small>
      </div>
      
      <button id="confirmTransferBtn" class="primary-btn" style="margin-top:20px">Submit Transfer for Review</button>
      <button id="backBtnAlt" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `
  
  document.getElementById('backBtn').onclick = showAddMoneyEnhanced
  document.getElementById('backBtnAlt').onclick = showAddMoneyEnhanced
  
  document.getElementById('confirmTransferBtn').onclick = () => {
    const amount = Number(document.getElementById('transferAmount').value)
    if (!amount || amount <= 0) return alert('Enter valid amount ❌')

    alert(`Transfer submitted for review ✅\n\nUse the payment reference shown above when sending the transfer. Your wallet will be credited after the bank confirms receipt.`)
  }
}

function showAddMoneyWithDigitalWallet(method) {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Add Money with ${method.name}</h2>
      </div>

      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>${method.name} wallet</span>
          <span class="status">Instant</span>
        </div>
        <p style="color:#a7b3c4;margin-top:10px;">Enter your ${method.name} account details to fund your OGXpay wallet.</p>
      </div>

      <div class="exchange-panel">
        <label class="field-label">Phone number or account number</label>
        <input id="digitalWalletAccount" class="input" type="text" placeholder="Enter account details" />
        <label class="field-label">Amount</label>
        <input id="digitalWalletAmount" class="input" type="number" min="100" step="100" value="10000" placeholder="Enter amount" />
      </div>

      <button id="confirmDigitalWalletBtn" class="primary-btn" style="margin-top:20px">Continue with ${method.name}</button>
      <button id="backBtnAlt" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showAddMoneyEnhanced
  document.getElementById('backBtnAlt').onclick = showAddMoneyEnhanced
  document.getElementById('confirmDigitalWalletBtn').onclick = () => {
    const account = document.getElementById('digitalWalletAccount').value.trim()
    const amount = Number(document.getElementById('digitalWalletAmount').value)
    if (!account || !amount || amount <= 0) return alert('Enter valid account details and amount ❌')
    alert(`${method.name} funding request submitted ✅\n${formatMoney(amount)} will be added after confirmation.`)
  }
}

function showAddMoneyWithUSSD(method) {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Add Money via USSD</h2>
      </div>
      
      <div class="wallet-card premium" style="text-align:center;">
        <p style="color:#a7b3c4;margin-bottom:20px;">Dial the code below from your phone to add money instantly</p>
        <div style="background:rgba(24,224,111,0.1);padding:20px;border-radius:16px;margin:20px 0;">
          <small style="color:#a7b3c4;">USSD Code</small>
          <h1 style="font-family:monospace;letter-spacing:4px;margin:12px 0;">*737#</h1>
        </div>
        <p style="color:#a7b3c4;font-size:13px;">Then select OGXpay from the menu</p>
      </div>
      
      <div class="exchange-panel">
        <label class="field-label">Select Amount</label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          ${[5000, 10000, 25000, 50000].map(amt => `
            <button class="outline-btn amountBtn" data-amount="${amt}" style="padding:12px;">${formatMoney(amt)}</button>
          `).join('')}
        </div>
      </div>
      
      <button id="backBtn2" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  
  document.getElementById('backBtn').onclick = showAddMoneyEnhanced
  document.getElementById('backBtn2').onclick = showAddMoneyEnhanced
  
  document.querySelectorAll('.amountBtn').forEach(btn => {
    btn.onclick = () => {
      const amount = Number(btn.dataset.amount)
      alert(`USSD initiated for ${formatMoney(amount)}\n\nCode: *737#\n\nNote: You'll receive the code on your registered phone`)
    }
  })
}

// QR Code Payments
function showQrCodePayments() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>QR Code Payments</h2>
      </div>
      
      <div class="section-title"><h2>Your QR Codes</h2></div>
      ${qrCodes.length > 0 ? `
        <div class="notification-list">
          ${qrCodes.map(qr => `
            <div class="notification-item">
              <div style="font-size:32px;">📱</div>
              <div class="notif-body">
                <strong>${qr.purpose}</strong>
                <small>${qr.status} • ${qr.scans} scans</small>
              </div>
            </div>
          `).join('')}
        </div>
      ` : '<p style="color:#a7b3c4;text-align:center;padding:20px;">No QR codes yet</p>'}
      
      <button class="primary-btn" style="margin:20px 0;" onclick="alert('Generating new QR code... 📱')">+ Generate New QR Code</button>
      
      <div class="section-title"><h2>Scan to Pay</h2></div>
      <div class="wallet-card" style="text-align:center;">
        <p style="color:#a7b3c4;margin-bottom:16px;">Scan QR code to send money instantly</p>
        <div style="width:150px;height:150px;background:linear-gradient(45deg,#18e06f,#0aa84f);border-radius:16px;margin:16px auto;display:grid;place-items:center;color:white;font-size:48px;">
          🔲
        </div>
        <button class="outline-btn" style="margin-top:12px;" onclick="alert('Opening camera... 📷')">📷 Scan QR</button>
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Debit card details
function showDebitCardManagement() {
  const card = virtualCards[0]
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Debit Card</h2>
      </div>
      
      <div class="wallet-card premium" style="margin-bottom:16px;">
        <div class="wallet-top">
          <span>OGXpay Debit Card</span>
          <strong>MASTERCARD</strong>
        </div>
        <div style="font-size:28px;letter-spacing:4px;margin:30px 0 22px;">•••• •••• •••• ${virtualCards[0]?.cardNumber.slice(-4) || '1098'}</div>
        <div class="wallet-top" style="margin-bottom:0;">
          <small>${currentUser.fullName || 'Cardholder'}</small>
          <small>VALID THRU ${virtualCards[0]?.expiry || '12/26'}</small>
        </div>
      </div>

      <div class="exchange-panel" style="margin-bottom:16px;text-align:center;">
        <strong>Debit Card</strong>
        <p style="color:#f7c948;margin:8px 0 0;font-size:14px;font-weight:700;">Coming soon</p>
        <small style="color:#a7b3c4;display:block;margin-top:6px;">Card setup and payments will be available soon.</small>
      </div>

      <div class="section-title"><h2>Card details</h2></div>
      <div class="security-list" style="margin-bottom:16px;">
        <div class="security-row"><span>Network</span><strong>Mastercard</strong></div>
        <div class="security-row"><span>Cardholder</span><strong>${currentUser.fullName || 'Cardholder'}</strong></div>
        <div class="security-row"><span>Usage</span><strong>Unavailable</strong></div>
        <div class="security-row"><span>Status</span><strong style="color:#f7c948;">Coming soon</strong></div>
      </div>

      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Advanced Budget Planner
function showAdvancedBudgetPlanner() {
  const totalBudget = budgets.reduce((sum, b) => sum + b.limit, 0)
  const totalSpent = budgets.reduce((sum, b) => sum + b.spent, 0)
  
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Budget Planner</h2>
      </div>
      
      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>Total Budget (August)</span>
          <span>${formatMoney(totalBudget)}</span>
        </div>
        <div class="progress-bar" style="margin:16px 0;">
          <div class="progress-fill" style="width:${(totalSpent/totalBudget)*100}%;background:#18e06f;"></div>
        </div>
        <small style="color:#a7b3c4;">Spent: ${formatMoney(totalSpent)} (${((totalSpent/totalBudget)*100).toFixed(0)}%)</small>
      </div>
      
      <div class="section-title"><h2>Category Budgets</h2></div>
      <div class="security-list">
        ${budgets.map((budget, idx) => {
          const percent = Math.min((budget.spent / budget.limit) * 100, 100)
          const isExceeded = budget.spent > budget.limit
          const colors = ['#18e06f', '#56d5ff', '#f7c948', '#ff8a8a']
          return `
            <div id="budget${idx}" class="security-row" style="padding:16px 8px;border-bottom:1px solid rgba(255,255,255,0.06);">
              <div style="flex:1;">
                <strong>${budget.category}</strong>
                <div class="progress-bar" style="margin:8px 0;height:6px;">
                  <div class="progress-fill" style="width:${percent}%;background:${colors[idx] || '#18e06f'};"></div>
                </div>
                <small style="color:#a7b3c4;">${formatMoney(budget.spent)} / ${formatMoney(budget.limit)}</small>
              </div>
              <span class="status-pill ${isExceeded ? 'warning' : 'success'}" style="white-space:nowrap;">${isExceeded ? '⚠️ Over' : '✓ OK'}</span>
            </div>
          `
        }).join('')}
      </div>
      
      <button class="primary-btn" style="margin-top:20px;" onclick="alert('Adding new budget category... ➕')">+ Add Category Budget</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `
  
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

// Biometric Login Setup
function showBiometricLogin() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Biometric Login</h2>
      </div>
      
      ${!biometricSettings.isSetup ? `
        <div class="wallet-card premium" style="text-align:center;margin-bottom:20px;">
          <h3 style="margin-bottom:12px;">🔐 Enable Biometric Auth</h3>
          <p style="color:#a7b3c4;margin-bottom:20px;">Use your fingerprint or face to login securely</p>
          
          <button class="primary-btn" style="margin-bottom:10px;" id="enableFingerprintBtn">👆 Enable Fingerprint</button>
          <button class="primary-btn" id="enableFaceIdBtn">🆔 Enable Face ID</button>
        </div>
      ` : `
        <div class="wallet-card" style="background:linear-gradient(135deg,rgba(24,224,111,0.1),rgba(0,168,79,0.1));">
          <div style="text-align:center;padding:20px 0;">
            <h2 style="font-size:48px;margin-bottom:12px;">${biometricSettings.type === 'fingerprint' ? '👆' : '🆔'}</h2>
            <strong>${biometricSettings.type === 'fingerprint' ? 'Fingerprint' : 'Face ID'} Authentication Enabled</strong>
            <small style="color:#a7b3c4;display:block;margin-top:8px;">Last used: ${biometricSettings.lastUsed || 'Never'}</small>
          </div>
        </div>
        
        <button class="outline-btn" style="margin:20px 0;" id="disableBioBtn">Disable Biometric Login</button>
      `}
      
      <div class="section-title"><h2>Security</h2></div>
      <div class="wallet-card">
        <p style="color:#a7b3c4;font-size:13px;">Biometric authentication is encrypted and stored securely on your device. It cannot be used to access your funds without your consent.</p>
      </div>
      
      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `
  
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  
  if (document.getElementById('enableFingerprintBtn')) {
    document.getElementById('enableFingerprintBtn').onclick = () => {
      alert('📱 Biometric setup on this platform\n\nFingerprint would be registered on your device')
      biometricSettings.enabled = true
      biometricSettings.type = 'fingerprint'
      biometricSettings.isSetup = true
      saveBiometricSettings()
      showBiometricLogin()
    }
    document.getElementById('enableFaceIdBtn').onclick = () => {
      alert('📱 Face ID setup on this platform\n\nFace recognition would be registered on your device')
      biometricSettings.enabled = true
      biometricSettings.type = 'faceId'
      biometricSettings.isSetup = true
      saveBiometricSettings()
      showBiometricLogin()
    }
  }
  
  if (document.getElementById('disableBioBtn')) {
    document.getElementById('disableBioBtn').onclick = () => {
      if (window.confirm('Disable biometric login?')) {
        biometricSettings.enabled = false
        biometricSettings.isSetup = false
        saveBiometricSettings()
        showBiometricLogin()
      }
    }
  }
}

// Enhanced Device Management with Security
function showEnhancedDeviceManagement() {
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Trusted Devices</h2>
      </div>
      
      <div class="wallet-card" style="background:rgba(24,224,111,0.08);border:1px solid rgba(24,224,111,0.2);">
        <p style="color:#7ef0b0;font-weight:600;">🔒 ${trustedDevicesEnhanced.filter(d => d.active).length} device(s) active</p>
      </div>
      
      <div class="section-title"><h2>Active Devices</h2></div>
      <div class="security-list">
        ${trustedDevicesEnhanced.map((device, idx) => `
          <div class="security-row" style="padding:16px 8px;border-bottom:1px solid rgba(255,255,255,0.06);">
            <div style="flex:1;">
              <strong>${device.name}</strong>
              <small style="color:#a7b3c4;display:block;margin-top:4px;">${device.os} • ${device.location}</small>
              <small style="color:#a7b3c4;">Last seen: ${device.lastSeen}</small>
            </div>
            <button id="logoutBtn${idx}" class="text-btn" style="color:#ff8a8a;font-size:11px;padding:4px 0;">Logout</button>
          </div>
        `).join('')}
      </div>
      
      <button class="outline-btn" style="margin-top:20px;" onclick="alert('Logging out from all other devices... 🔓')">🚪 Logout All Other Devices</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `
  
  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
  
  trustedDevicesEnhanced.forEach((device, idx) => {
    document.getElementById(`logoutBtn${idx}`).onclick = () => {
      if (window.confirm(`Logout from ${device.name}?`)) {
        trustedDevicesEnhanced.splice(idx, 1)
        saveTrustedDevicesEnhanced()
        recordAccountActivity('Device logged out', device.name + ' (' + device.os + ')', 'Updated')
        showEnhancedDeviceManagement()
      }
    }
  })
}

// ============ NEW PREMIUM FEATURES ============

// Feature: Escrow Payments
function showEscrow() {
  const heldEscrows = escrowTransactions.filter(e => e.status === 'Held')
  const heldTotal = heldEscrows.reduce((sum, e) => sum + e.amount, 0)
  
  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Escrow Payments</h2>
      </div>

      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>Funds Held in Escrow</span>
          <span class="status">🔒</span>
        </div>
        <h1>${formatMoney(heldTotal)}</h1>
        <p>${heldEscrows.length} active escrow(s)</p>
      </div>

      <div class="section-title">
        <h2>New Escrow</h2>
      </div>
      <div class="exchange-panel">
        <label class="field-label">Recipient</label>
        <input id="escrowRecipient" class="input" placeholder="Recipient name" />
        <label class="field-label">Purpose</label>
        <input id="escrowPurpose" class="input" placeholder="e.g. Deposit for new apartment" />
        <label class="field-label">Amount to Hold</label>
        <input id="escrowAmount" class="input" type="number" value="50000" placeholder="Enter amount" />
      </div>
      <button id="createEscrowBtn" class="primary-btn" style="margin-top:16px">🔒 Create Escrow</button>

      <div class="section-title"><h2>Active Escrows</h2></div>
      ${escrowTransactions.length > 0 ? `
        <div class="notification-list">
          ${escrowTransactions.map((escrow, idx) => {
            const percent = escrow.status === 'Released' || escrow.status === 'Completed' ? 100 : Math.min((escrow.amount / (escrow.amount + 1)) * 100, 100)
            return `
              <div class="notification-item">
                <div style="font-size:32px;">🔒</div>
                <div class="notif-body" style="flex:1;">
                  <strong>${escrow.purpose}</strong>
                  <small style="color:#a7b3c4;display:block;margin-top:4px;">${escrow.recipient} • ${formatMoney(escrow.amount)}</small>
                  <small><span class="status-pill ${escrow.status === 'Held' ? 'warning' : 'success'}">${escrow.status}</span></small>
                </div>
                ${escrow.status === 'Held' ? `
                  <div style="display:flex;flex-direction:column;gap:6px;">
                    <button id="releaseEscrowBtn${idx}" class="text-btn" style="color:#18e06f;font-size:11px;">✅ Release</button>
                    <button id="refundEscrowBtn${idx}" class="text-btn" style="color:#ff8a8a;font-size:11px;">↩️ Refund</button>
                  </div>
                ` : ''}
              </div>
            `
          }).join('')}
        </div>
      ` : '<p style="color:#a7b3c4;text-align:center;padding:20px;">No escrows yet. Create your first one above.</p>'}

      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard

  document.getElementById('createEscrowBtn').onclick = () => {
    const recipient = document.getElementById('escrowRecipient').value.trim()
    const purpose = document.getElementById('escrowPurpose').value.trim()
    const amount = Number(document.getElementById('escrowAmount').value)

    if (!recipient || !purpose) return alert('Enter recipient and purpose ❌')
    if (!amount || amount <= 0) return alert('Enter a valid amount ❌')
    if (amount > balance) return alert('Insufficient balance ❌')

    balance -= amount
    saveBalance()
    addTransaction(`Escrow Hold: ${purpose}`, amount, 'debit')

    escrowTransactions.unshift({
      id: Date.now(),
      recipient,
      purpose,
      amount,
      status: 'Held',
      created: new Date().toLocaleDateString()
    })
    saveEscrowTransactions()

    recordAccountActivity('Escrow created', `${purpose} • ${formatMoney(amount)} for ${recipient}`, 'Held')
    alert(`Escrow created ✅\n${formatMoney(amount)} held securely for ${recipient}`)
    showEscrow()
  }

  escrowTransactions.forEach((escrow, idx) => {
    if (escrow.status !== 'Held') return
    const releaseBtn = document.getElementById(`releaseEscrowBtn${idx}`)
    if (releaseBtn) {
      releaseBtn.onclick = () => {
        if (!window.confirm(`Release ${formatMoney(escrow.amount)} to ${escrow.recipient}?`)) return
        escrow.status = 'Released'
        saveEscrowTransactions()
        recordAccountActivity('Escrow released', `${formatMoney(escrow.amount)} released to ${escrow.recipient}`, 'Success')
        alert(`Escrow released ✅\n${formatMoney(escrow.amount)} sent to ${escrow.recipient}`)
        showEscrow()
      }
    }
    const refundBtn = document.getElementById(`refundEscrowBtn${idx}`)
    if (refundBtn) {
      refundBtn.onclick = () => {
        if (!window.confirm(`Refund ${formatMoney(escrow.amount)} back to your wallet?`)) return
        escrow.status = 'Refunded'
        balance += escrow.amount
        saveBalance()
        saveEscrowTransactions()
        addTransaction(`Escrow Refund: ${escrow.purpose}`, escrow.amount, 'credit')
        recordAccountActivity('Escrow refunded', `${formatMoney(escrow.amount)} returned from ${escrow.purpose}`, 'Success')
        alert(`Escrow refunded ✅\n${formatMoney(escrow.amount)} returned to your wallet`)
        showEscrow()
      }
    }
  })
}

// Feature: International Remittance
function showRemittanceTransfers() {
  const rates = {
    USD: 1500,
    EUR: 1700,
    GBP: 2000
  }
  const countries = {
    USD: '🇺🇸 United States',
    EUR: '🇪🇺 Europe (Eurozone)',
    GBP: '🇬🇧 United Kingdom'
  }

  const totalSent = remittanceTransfers.reduce((sum, t) => sum + t.amountNgn, 0)

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Remittance Transfers</h2>
      </div>

      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>Total Sent Abroad</span>
          <span class="status">🌍</span>
        </div>
        <h1>${formatMoney(totalSent)}</h1>
        <p>${remittanceTransfers.length} transfer(s) sent</p>
      </div>

      <div class="section-title"><h2>Send Money Abroad</h2></div>
      <div class="exchange-panel">
        <label class="field-label">Recipient Name</label>
        <input id="remitRecipient" class="input" placeholder="Recipient full name" />
        <label class="field-label">Destination Country</label>
        <select id="remitCountry" class="input currency-select">
          ${Object.entries(countries).map(([code, name]) => `
            <option value="${code}">${name}</option>
          `).join('')}
        </select>
        <label class="field-label">Recipient IBAN / Account</label>
        <input id="remitAccount" class="input" placeholder="Enter bank account / IBAN" />
        <label class="field-label">Amount to Send (Foreign)</label>
        <input id="remitAmount" class="input" type="number" value="100" placeholder="Enter amount" />
        
        <div style="background:rgba(86,213,255,0.08);padding:12px;border-radius:12px;margin-top:12px;">
          <small style="color:#a7b3c4;">FX Rate: <strong>1 USD = ₦1,500</strong></small><br/>
          <small style="color:#a7b3c4;">You'll pay: <strong style="color:#f8a657;" id="remitTotalNgn">₦0.00</strong></small><br/>
          <small style="color:#a7b3c4;">Fee (0.9%): <strong style="color:#ff8a8a;" id="remitFee">₦0.00</strong></small>
        </div>
      </div>
      <button id="sendRemitBtn" class="primary-btn" style="margin-top:16px">🌍 Send Remittance</button>

      <div class="section-title"><h2>Sent Transfers</h2></div>
      ${remittanceTransfers.length > 0 ? `
        <div class="notification-list">
          ${remittanceTransfers.slice(0, 5).map(transfer => `
            <div class="notification-item">
              <div style="font-size:32px;">🌍</div>
              <div class="notif-body">
                <strong>${transfer.recipient}</strong>
                <small style="color:#a7b3c4;display:block;margin-top:4px;">${transfer.currency}${transfer.amount} → ${transfer.country}</small>
                <small style="color:#a7b3c4;">${formatMoney(transfer.amountNgn)} • ${transfer.date}</small>
              </div>
              <span class="status-pill success">Sent</span>
            </div>
          `).join('')}
        </div>
      ` : '<p style="color:#a7b3c4;text-align:center;padding:20px;">No remittance transfers yet</p>'}

      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard

  const countrySelect = document.getElementById('remitCountry')
  const amountInput = document.getElementById('remitAmount')
  const feeEl = document.getElementById('remitFee')
  const totalEl = document.getElementById('remitTotalNgn')

  const updateRemitPreview = () => {
    const code = countrySelect.value
    const amount = Number(amountInput.value) || 0
    const rate = rates[code] || 1500
    const gross = amount * rate
    const fee = Math.round(gross * 0.009)
    feeEl.textContent = formatMoney(fee)
    totalEl.textContent = formatMoney(gross + fee)
  }

  amountInput.oninput = updateRemitPreview
  countrySelect.onchange = () => {
    const code = countrySelect.value
    document.querySelector('.wallet-card .status').closest('.exchange-panel')?.querySelector('small strong')?.textContent
    // Update rate display
    const rateBox = document.querySelector('.exchange-panel small strong')
    if (rateBox) rateBox.textContent = `1 ${code} = ₦${rates[code].toLocaleString()}`
    updateRemitPreview()
  }
  updateRemitPreview()

  document.getElementById('sendRemitBtn').onclick = () => {
    const recipient = document.getElementById('remitRecipient').value.trim()
    const account = document.getElementById('remitAccount').value.trim()
    const code = countrySelect.value
    const amount = Number(amountInput.value)

    if (!recipient || !account) return alert('Enter recipient name and account ❌')
    if (!amount || amount <= 0) return alert('Enter a valid amount ❌')

    const gross = amount * (rates[code] || 1500)
    const fee = Math.round(gross * 0.009)
    const total = gross + fee

    if (total > balance) return alert('Insufficient balance ❌')

    balance -= total
    saveBalance()
    addTransaction(`Remittance: ${recipient}`, total, 'debit')

    remittanceTransfers.unshift({
      id: Date.now(),
      recipient,
      amount: amount.toFixed(2),
      currency: code,
      amountNgn: total,
      country: countries[code],
      account,
      date: new Date().toLocaleDateString()
    })
    saveRemittanceTransfers()

    recordAccountActivity('Remittance sent', `${code}${amount.toFixed(2)} to ${recipient} • ${formatMoney(total)}`, 'Success')
    alert(`Remittance sent ✅\n${code}${amount.toFixed(2)} to ${recipient}\nTotal (incl. fee): ${formatMoney(total)}`)
    showRemittanceTransfers()
  }
}

// Feature: Auto-Lock / Session Timeout
function showAutoLockSettings() {
  const timeoutOptions = [1, 5, 15, 30]

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Auto-Lock</h2>
      </div>

      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>Session Protection</span>
          <span class="status">${autoLockSettings.enabled ? 'On' : 'Off'}</span>
        </div>
        <h1 style="font-size:36px;">${autoLockSettings.enabled ? '⏰ ' + autoLockSettings.timeoutMinutes + ' min' : '⏸️ Off'}</h1>
        <p>App locks after inactivity</p>
      </div>

      <div class="section-title"><h2>Lock After</h2></div>
      <div class="grid" style="grid-template-columns:1fr 1fr;">
        ${timeoutOptions.map(min => `
          <div class="card ${autoLockSettings.timeoutMinutes === min ? 'active-card' : ''}" id="timeoutOpt${min}" data-min="${min}" style="text-align:center;padding:16px;border:2px solid ${autoLockSettings.timeoutMinutes === min ? '#18e06f' : 'rgba(255,255,255,0.08)'};">${min} min</div>
        `).join('')}
        <div class="card ${!autoLockSettings.enabled ? 'active-card' : ''}" id="timeoutOffOpt" data-min="0" style="text-align:center;padding:16px;border:2px solid ${!autoLockSettings.enabled ? '#ff8a8a' : 'rgba(255,255,255,0.08)'};">🚫 Off</div>
      </div>

      <div class="section-title"><h2>Security Note</h2></div>
      <div class="wallet-card" style="background:rgba(24,224,111,0.06);border:1px solid rgba(24,224,111,0.15);">
        <p style="color:#a7b3c4;font-size:13px;">🔒 When auto-lock triggers, you'll need to enter your PIN to resume. Your current screen is preserved — no data is lost.</p>
      </div>

      <button id="lockNowBtn" class="primary-btn" style="margin-top:20px">🔒 Lock Now</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard

  document.querySelectorAll('.card[data-min]').forEach(card => {
    card.onclick = () => {
      const min = Number(card.dataset.min)
      if (min === 0) {
        autoLockSettings.enabled = false
      } else {
        autoLockSettings.enabled = true
        autoLockSettings.timeoutMinutes = min
      }
      saveAutoLockSettings()
      recordAccountActivity('Auto-Lock settings updated', autoLockSettings.enabled ? `${autoLockSettings.timeoutMinutes} minute(s) timeout` : 'Auto-lock disabled', 'Updated')
      alert(autoLockSettings.enabled ? `Auto-lock set to ${autoLockSettings.timeoutMinutes} minute(s) ✅` : 'Auto-lock disabled ⏸️')
      showAutoLockSettings()
    }
  })

  document.getElementById('lockNowBtn').onclick = () => {
    showAutoLockScreen()
  }
}

// Auto-Lock Screen (PIN required to resume)
function showAutoLockScreen() {
  app.innerHTML = `
    <div class="mobile-app login-page">
      <div class="login-card premium-shell">
        <div class="brand-badge"><span class="ogx">OGX</span><span class="pay">pay</span></div>
        <div class="login-hero">
          <span class="eyebrow">Session locked</span>
          <h1>🔒 App Locked</h1>
          <p style="color:#a7b3c4;font-size:14px;">Enter your PIN to continue</p>
        </div>

        <div class="exchange-panel" style="margin-top:20px;">
          <label class="field-label">Wallet PIN</label>
          ${passwordInput('unlockPin', '••••', 'maxlength="4" autofocus')}
        </div>

        <button id="unlockBtn" class="primary-btn" style="margin-top:20px">Unlock</button>
        <button id="logoutLockBtn" class="outline-btn" style="margin-top:12px">Logout Instead</button>
      </div>
    </div>
  `

  document.getElementById('unlockBtn').onclick = () => {
    const pin = document.getElementById('unlockPin').value.trim()
    const savedPin = localStorage.getItem('ogx_pin') || ''

    if (!pin) return alert('Enter your PIN ❌')
    if (pin !== savedPin) {
      document.getElementById('unlockPin').value = ''
      return alert('Incorrect PIN ❌')
    }

    recordAccountActivity('Session unlocked', 'Auto-lock released with PIN', 'Success')
    showDashboard()
  }

  document.getElementById('logoutLockBtn').onclick = () => {
    if (window.confirm('Log out of OGXpay?')) {
      localStorage.setItem('ogx_onboarding', 'false')
      showLogin()
    }
  }
}

// Feature: Savings Challenges
function showSavingsChallenges() {
  const totalSaved = savingsChallenges.reduce((sum, c) => sum + c.saved, 0)
  const completed = savingsChallenges.filter(c => c.saved >= c.target).length

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Savings Challenges</h2>
      </div>

      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>Challenge Progress</span>
          <span class="status">${completed}/${savingsChallenges.length}</span>
        </div>
        <h1>${formatMoney(totalSaved)}</h1>
        <p>Saved across challenges</p>
      </div>

      <div class="notification-list">
        ${savingsChallenges.map((challenge, idx) => {
          const percent = Math.min((challenge.saved / challenge.target) * 100, 100)
          const isCompleted = challenge.saved >= challenge.target
          return `
            <div class="notification-item" style="background:rgba(24,224,111,0.04);border:1px solid rgba(24,224,111,0.1);">
              <div style="font-size:32px;">${challenge.icon}</div>
              <div class="notif-body" style="flex:1;">
                <strong>${challenge.name}</strong>
                <small style="color:#a7b3c4;display:block;margin-top:4px;">Day ${challenge.currentDay} of ${challenge.days}</small>
                <div class="progress-bar" style="margin:8px 0;height:6px;">
                  <div class="progress-fill" style="width:${percent}%;background:${challenge.color};"></div>
                </div>
                <small style="color:#a7b3c4;">${formatMoney(challenge.saved)} / ${formatMoney(challenge.target)}</small>
                <small style="display:block;margin-top:4px;">Reward: <strong style="color:#f7c948;">${formatMoney(challenge.reward)} cashback</strong></small>
              </div>
              ${!isCompleted ? `
                <button id="depositChallengeBtn${idx}" class="text-btn" style="color:#18e06f;font-size:11px;">💸 Save</button>
              ` : `<span class="status-pill success">🏆 Done</span>`}
            </div>
          `
        }).join('')}
      </div>

      <div style="background:rgba(247,201,72,0.06);border:1px solid rgba(247,201,72,0.15);padding:12px;border-radius:12px;margin-top:16px;">
        <small style="color:#a7b3c4;">💡 Complete a challenge to earn its cashback reward instantly.</small>
      </div>

      <button id="backHomeBtn" class="outline-btn" style="margin-top:20px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard

  savingsChallenges.forEach((challenge, idx) => {
    if (challenge.saved >= challenge.target) return
    const depositBtn = document.getElementById(`depositChallengeBtn${idx}`)
    if (depositBtn) {
      depositBtn.onclick = () => {
        const dailyAmount = Math.round(challenge.target / challenge.days / 1000) * 1000
        const amount = Math.min(dailyAmount, challenge.target - challenge.saved)

        if (amount > balance) return alert('Insufficient balance ❌')

        challenge.saved += amount
        challenge.currentDay = Math.min(challenge.currentDay + 1, challenge.days)
        balance -= amount
        saveBalance()
        saveSavingsChallenges()
        addTransaction(`Challenge: ${challenge.name}`, amount, 'debit')

        if (challenge.saved >= challenge.target) {
          cashbackBalance += challenge.reward
          saveCashback()
          recordAccountActivity('Challenge completed', `${challenge.name} • reward ${formatMoney(challenge.reward)}`, 'Success')
          alert(`🎉 Challenge completed!\nYou earned ${formatMoney(challenge.reward)} cashback!`)
        } else {
        }

        showSavingsChallenges()
      }
    }
  })
}

// Feature: Monthly Report + Cashflow Forecast
function showMonthlyReport() {
  const totalIn = transactions.filter(t => t.type === 'credit').reduce((sum, t) => sum + t.amount, 0)
  const totalOut = transactions.filter(t => t.type === 'debit').reduce((sum, t) => sum + t.amount, 0)
  const netSaved = totalIn - totalOut

  // Build forecast based on daily trend
  const monthSpend = spendingTrends.monthly[spendingTrends.monthly.length - 1] || 245000
  const avgDailySpend = Math.round(monthSpend / 30)
  const projectedEnd = balance - (avgDailySpend * 12) // 12 days left in month
  const maxForecast = Math.max(balance, projectedEnd, 100000)

  const forecastDays = ['Today', '+3d', '+6d', '+9d', '+12d']
  const forecastValues = []
  for (let i = 0; i < forecastDays.length; i++) {
    forecastValues.push(balance - (avgDailySpend * i * 3))
  }

  const categories = Object.entries(spendingTrends.topCategories)
  const topCat = categories.sort((a, b) => b[1] - a[1])[0]
  const largestExpense = transactions.filter(t => t.type === 'debit').sort((a, b) => b.amount - a.amount)[0]

  app.innerHTML = `
    <div class="mobile-app">
      <div class="page-header">
        <button id="backBtn" class="back-circle">←</button>
        <h2>Monthly Report</h2>
      </div>

      <div class="wallet-card premium">
        <div class="wallet-top">
          <span>August Summary</span>
          <span class="status">📄</span>
        </div>
        <div class="report-metrics" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px;">
          <div style="background:rgba(24,224,111,0.08);padding:12px;border-radius:12px;">
            <small style="color:#a7b3c4;">Money In</small>
            <strong style="color:#18e06f;display:block;font-size:16px;">${formatMoney(totalIn)}</strong>
          </div>
          <div style="background:rgba(255,138,138,0.08);padding:12px;border-radius:12px;">
            <small style="color:#a7b3c4;">Money Out</small>
            <strong style="color:#ff8a8a;display:block;font-size:16px;">${formatMoney(totalOut)}</strong>
          </div>
          <div style="background:rgba(86,213,255,0.08);padding:12px;border-radius:12px;grid-column:1/-1;">
            <small style="color:#a7b3c4;">Net Position</small>
            <strong style="color:#56d5ff;display:block;font-size:20px;">${netSaved >= 0 ? '+' : '-'}${formatMoney(Math.abs(netSaved))}</strong>
          </div>
        </div>
      </div>

      <div class="section-title"><h2>30-Day Cashflow Forecast</h2></div>
      <div class="wallet-card">
        <small style="color:#a7b3c4;">Projected balance if current trends continue</small>
        <div class="chart-bars" style="margin-top:16px;height:100px;align-items:flex-end;display:flex;gap:8px;">
          ${forecastValues.map((val, i) => `
            <div class="bar-column" style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;">
              <span class="bar" style="height:${Math.min((val / maxForecast) * 100, 100)}%;background:${i === 0 ? '#18e06f' : val < balance ? '#56d5ff' : '#f7c948'};width:100%;border-radius:4px;"></span>
              <small style="margin-top:6px;color:#a7b3c4;font-size:9px;">${forecastDays[i]}</small>
            </div>
          `).join('')}
        </div>
        <div style="display:flex;justify-content:center;gap:16px;margin-top:12px;flex-wrap:wrap;">
          <small style="color:#a7b3c4;">Today: <strong>${formatMoney(balance)}</strong></small>
          <small style="color:#a7b3c4;">Projected (12d): <strong style="color:${projectedEnd < balance ? '#ff8a8a' : '#18e06f'}">${formatMoney(Math.max(projectedEnd, 0))}</strong></small>
        </div>
      </div>

      <div class="section-title"><h2>Highlights</h2></div>
      <div class="security-list">
        <div class="security-row">
          <div>
            <strong>🏆 Best Saving Day</strong>
            <small>Most money kept in wallet</small>
          </div>
          <strong style="color:#18e06f;">${netSaved >= 0 ? 'On Track' : 'Below Target'}</strong>
        </div>
        <div class="security-row">
          <div>
            <strong>📊 Top Spending Category</strong>
            <small>${topCat ? topCat[0] : '—'}</small>
          </div>
          <strong>${topCat ? formatMoney(topCat[1]) : '—'}</strong>
        </div>
        <div class="security-row">
          <div>
            <strong>💸 Largest Expense</strong>
            <small>${largestExpense ? largestExpense.title : '—'}</small>
          </div>
          <strong style="color:#ff8a8a;">${largestExpense ? formatMoney(largestExpense.amount) : '—'}</strong>
        </div>
      </div>

      <button class="primary-btn" style="margin-top:20px" onclick="alert('Report downloaded as PDF 📄')">⬇️ Download Report</button>
      <button id="backHomeBtn" class="outline-btn" style="margin-top:12px">Back</button>
    </div>
  `

  document.getElementById('backBtn').onclick = showDashboard
  document.getElementById('backHomeBtn').onclick = showDashboard
}

async function handlePaystackReturn() {
  const params = new URLSearchParams(window.location.search)
  if (params.get('payment') !== 'paystack' || !params.get('reference')) return false

  const token = localStorage.getItem('ogx_token')
  if (!token) return false

  try {
    const response = await fetch(`/api/wallet/paystack/verify/${encodeURIComponent(params.get('reference'))}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || 'Payment verification failed')
    await syncWalletFromDatabase()
    alert('Payment successful. Your wallet has been funded ✅')
  } catch (error) {
    alert(`${error.message} ❌`)
  } finally {
    window.history.replaceState({}, document.title, window.location.pathname)
  }
  return true
}

async function initializeApp() {
  const path = window.location.pathname.replace(/\/$/, '')
  if (path.startsWith('/admin')) {
    if (path !== '/admin/login') window.history.replaceState({}, '', '/admin/login')
    const { initializeAdminPanel } = await import('./admin.js')
    initializeAdminPanel(app)
    return
  }

  applyTheme()
  const token = localStorage.getItem('ogx_token')
  if (token) {
    await handlePaystackReturn()
    showDashboard()
    return
  }

  showLogin()
}

initializeApp()
