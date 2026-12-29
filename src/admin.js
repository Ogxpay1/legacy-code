import './admin.css'
import { demoOperations } from './admin-demo-data.js'

const navItems = [
  ['dashboard', '⌂', 'Dashboard'],
  ['users', '♙', 'Users'],
  ['wallets', '◈', 'Wallets'],
  ['payments', '▣', 'Payments'],
  ['airtime', '▤', 'Airtime'],
  ['data', '▥', 'Data'],
  ['crypto', '₿', 'Crypto'],
  ['transactions', '⇄', 'Transactions'],
  ['pending', '!', 'Pending transactions'],
  ['notifications', '♧', 'Notifications'],
  ['settings', '⚙', 'Settings'],
  ['audit', '≡', 'Audit log']
]

const state = {
  token: null,
  admin: null,
  page: 'dashboard',
  overview: null,
  users: [],
  transactions: [],
  audit: [],
  notifications: [],
  demoSettings: { platformName: 'OGX Pay', supportEmail: 'support@ogxpay.com', supportPhone: '+234 800 000 0000', currency: 'NGN', minimumDeposit: 1000, maximumDeposit: 10000000, withdrawalLimit: 1000000, transactionFee: 0.5, twoFactor: false },
  query: '',
  statusFilter: 'all',
  typeFilter: 'all',
  dateFrom: '',
  dateTo: '',
  pageNumber: 1,
  pageSize: 8,
  sidebarOpen: false,
  selectedUser: null
}

let root

const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character])

const money = value => new Intl.NumberFormat('en-NG', {
  style: 'currency', currency: 'NGN', maximumFractionDigits: 0
}).format(Number(value) || 0)

const formatDate = value => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '—'
const field = (label, value) => `<div class="admin-detail-field"><small>${label}</small><strong>${escapeHTML(value || '—')}</strong></div>`

async function adminRequest(path, options = {}) {
  if (!state.token) throw new Error('Admin session expired. Please sign in again.')
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${state.token}`,
      ...(options.headers || {})
    }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Admin request failed')
  return data
}

function notify(message, tone = 'success') {
  const toast = document.createElement('div')
  toast.className = `admin-toast ${tone}`
  toast.textContent = message
  root.append(toast)
  window.setTimeout(() => toast.remove(), 3200)
}

function showLogin(message = '') {
  state.token = null
  state.admin = null
  state.overview = null
  state.users = []
  state.transactions = []
  document.body.classList.add('admin-mode')
  root.className = 'admin-root'
  root.innerHTML = `
    <main class="admin-login-wrap">
      <section class="admin-login-panel">
        <a class="admin-brand" href="/" aria-label="OGX Pay home"><span class="brand-mark">O</span><span>OGX <b>PAY</b><small>ADMINISTRATION</small></span></a>
        <p class="admin-eyebrow">SECURE OPERATIONS</p>
        <h1>Admin sign in</h1>
        <p class="admin-login-copy">Use your administrator account to access platform operations.</p>
        ${message ? `<div class="admin-alert" role="alert">${escapeHTML(message)}</div>` : ''}
        <form id="admin-login-form" class="admin-form">
          <label for="admin-email">Admin email</label>
          <input id="admin-email" name="email" type="email" autocomplete="username" required placeholder="name@ogxpay.com" />
          <label for="admin-password">Admin password</label>
          <div class="admin-password-wrap"><input id="admin-password" name="password" type="password" autocomplete="current-password" required placeholder="Enter your password" /><button type="button" data-reveal="admin-password" aria-label="Show password">Show</button></div>
          <button class="admin-primary-button" type="submit"><span>Sign in</span><span aria-hidden="true">→</span></button>
          <p class="admin-login-footnote">Admin permissions are verified by the server. Demo data is never an authentication fallback.</p>
        </form>
      </section>
      <aside class="admin-login-aside"><div class="aside-topline">OGX PAY <span>OPERATIONS</span></div><div class="aside-art"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="orbit-core">OGX<br><b>PAY</b></div><span class="orbit-label label-users">Users</span><span class="orbit-label label-wallet">Wallets</span><span class="orbit-label label-flow">Payments</span></div><div class="aside-caption"><span>PLATFORM CONTROL</span><h2>One clear view<br />of every movement.</h2><p>Monitor accounts, transactions and operational activity in one protected workspace.</p></div><div class="aside-footer">SECURE ADMIN WORKSPACE <span>v1.0</span></div></aside>
    </main>`
  root.querySelector('#admin-login-form').addEventListener('submit', handleLogin)
  root.querySelector('[data-reveal]').addEventListener('click', event => {
    const input = root.querySelector(`#${event.currentTarget.dataset.reveal}`)
    const showing = input.type === 'password'
    input.type = showing ? 'text' : 'password'
    event.currentTarget.textContent = showing ? 'Hide' : 'Show'
    event.currentTarget.setAttribute('aria-label', `${showing ? 'Hide' : 'Show'} password`)
  })
}

async function handleLogin(event) {
  event.preventDefault()
  const form = event.currentTarget
  const button = form.querySelector('button[type="submit"]')
  const email = form.elements.email.value.trim()
  const password = form.elements.password.value
  button.disabled = true
  button.querySelector('span').textContent = 'Verifying…'
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: email, password })
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || data.user?.role !== 'admin') throw new Error('Unable to sign in with this administrator account.')
    state.token = data.token
    state.admin = data.user
    await loadWorkspace()
    await recordAudit('Admin login', 'Administrator signed in to the protected operations panel.', state.admin.email)
    window.history.pushState({}, '', '/admin/dashboard')
    renderShell()
  } catch (error) {
    state.token = null
    state.admin = null
    showLogin(error.message || 'Admin sign in failed. Check the API server and try again.')
  }
}

async function loadWorkspace() {
  const [overview, transactionResult, auditResult] = await Promise.all([
    adminRequest('/api/admin/overview'),
    adminRequest('/api/admin/transactions'),
    adminRequest('/api/admin/audit')
  ])
  state.overview = overview
  state.users = overview.users || []
  state.transactions = transactionResult.transactions || []
  state.audit = auditResult.logs || []
}

function renderShell() {
  root.className = 'admin-root'
  root.innerHTML = `
    <div class="admin-layout ${state.sidebarOpen ? 'sidebar-open' : ''}">
      <button class="admin-mobile-scrim" data-action="sidebar-close" aria-label="Close navigation"></button>
      <aside class="admin-sidebar">
        <a class="admin-brand" href="/admin/dashboard"><span class="brand-mark">O</span><span>OGX <b>PAY</b><small>ADMINISTRATION</small></span></a>
        <div class="sidebar-label">WORKSPACE</div>
        <nav aria-label="Admin navigation">${navItems.slice(0, 9).map(item => navLink(item)).join('')}<div class="sidebar-label sidebar-label-lower">MANAGE</div>${navItems.slice(9).map(item => navLink(item)).join('')}</nav>
        <div class="sidebar-bottom"><div class="admin-identity"><div class="identity-avatar">${escapeHTML((state.admin.fullName || 'A').slice(0, 1).toUpperCase())}</div><div><strong>${escapeHTML(state.admin.fullName || 'Administrator')}</strong><small>${escapeHTML(state.admin.email)}</small></div></div><button class="admin-nav-link logout-link" data-action="logout"><span class="nav-icon">↪</span><span>Log out</span></button></div>
      </aside>
      <main class="admin-main"><header class="admin-topbar"><button class="admin-menu-toggle" data-action="sidebar-toggle" aria-label="Toggle navigation">☰</button><div class="topbar-context"><small>OGX PAY / OPERATIONS</small><strong>${escapeHTML(navItems.find(item => item[0] === state.page)?.[2] || 'Dashboard')}</strong></div><div class="topbar-actions"><span class="live-indicator"><i></i> API connected</span><button class="admin-icon-button" data-action="refresh" title="Refresh data" aria-label="Refresh">↻</button><button class="topbar-avatar" data-action="profile" title="Signed in as ${escapeHTML(state.admin.email)}">${escapeHTML((state.admin.fullName || 'A').slice(0, 1).toUpperCase())}</button></div></header><section class="admin-content" id="admin-content"></section></main>
      ${state.selectedUser ? renderUserModal(state.selectedUser) : ''}
    </div>`
  root.querySelector('.admin-content').innerHTML = renderPage()
  root.querySelector('.admin-sidebar .admin-brand').addEventListener('click', event => {
    event.preventDefault()
    state.page = 'dashboard'
    state.query = ''
    state.pageNumber = 1
    window.history.pushState({}, '', '/admin/dashboard')
    renderShell()
  })
  bindShellEvents()
}

function navLink([key, icon, label]) {
  const selected = state.page === key
  return `<button class="admin-nav-link ${selected ? 'active' : ''}" data-page="${key}" ${selected ? 'aria-current="page"' : ''}><span class="nav-icon">${icon}</span><span>${label}</span>${key === 'pending' && pendingTransactions().length ? `<em>${pendingTransactions().length}</em>` : ''}</button>`
}

function renderPage() {
  const pages = {
    dashboard: renderDashboard,
    users: renderUsers,
    wallets: renderWallets,
    payments: () => renderOperations('payments'),
    airtime: () => renderOperations('airtime'),
    data: () => renderOperations('data'),
    crypto: () => renderOperations('crypto'),
    transactions: renderTransactions,
    pending: renderPending,
    notifications: renderNotifications,
    settings: renderSettings,
    audit: renderAudit
  }
  return (pages[state.page] || renderDashboard)()
}

function pageHeading(eyebrow, title, description, action = '') {
  return `<div class="admin-page-heading"><div><p class="admin-eyebrow">${eyebrow}</p><h1>${title}</h1><p>${description}</p></div>${action}</div>`
}

function metricCard(icon, title, value, note, tone = 'green') {
  return `<article class="metric-card"><div class="metric-icon ${tone}">${icon}</div><span class="metric-trend">${note}</span><small>${title}</small><strong>${value}</strong></article>`
}

function classify(transaction) {
  return `${transaction.category || ''} ${transaction.title || ''}`.toLowerCase()
}

function matchingTransactions(pattern) {
  return state.transactions.filter(transaction => pattern.test(classify(transaction)))
}

function pendingTransactions() {
  return state.transactions.filter(transaction => /pending|processing|review/i.test(transaction.status || ''))
}

function renderDashboard() {
  const metrics = state.overview.metrics
  const payments = matchingTransactions(/payment|paystack|funding/)
  const airtime = matchingTransactions(/airtime/)
  const data = matchingTransactions(/data bundle|data purchase|\bdata\b/)
  const crypto = matchingTransactions(/crypto|bitcoin|\bbtc\b|ethereum|\beth\b|\busdt\b/)
  const sum = rows => rows.reduce((total, row) => total + Number(row.amount || 0), 0)
  const recent = [...state.transactions].sort((a, b) => new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0)).slice(0, 6)
  return `${pageHeading('PLATFORM OVERVIEW', `Good ${timeGreeting()}, ${escapeHTML((state.admin.fullName || 'Admin').split(' ')[0])}`, 'Here is the latest view of OGX Pay operations.', '<button class="admin-secondary-button" data-action="refresh">↻ <span>Refresh</span></button>')}
    <div class="overview-strip"><span class="live-indicator"><i></i> Live platform data</span><span>Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><span class="provider-note">Provider integrations: <b>not connected</b></span></div>
    <div class="metrics-grid">
      ${metricCard('♙', 'Total users', Number(metrics.totalUsers).toLocaleString(), `${metrics.activeUsers} active`, 'green')}
      ${metricCard('◈', 'Total wallet balance', money(metrics.totalBalance), 'Across all user wallets', 'mint')}
      ${metricCard('⇄', 'Total transactions', Number(metrics.transactionCount).toLocaleString(), `${money(metrics.transactionVolume)} volume`, 'blue')}
      ${metricCard('▣', 'Total payments', `${payments.length}`, `${money(sum(payments))} recorded`, 'violet')}
      ${metricCard('▤', 'Airtime sales', money(sum(airtime)), `${airtime.length} recorded`, 'orange')}
      ${metricCard('▥', 'Data sales', money(sum(data)), `${data.length} recorded`, 'blue')}
      ${metricCard('₿', 'Crypto transactions', `${crypto.length}`, 'Provider feed not connected', 'violet')}
      ${metricCard('!', 'Pending transactions', `${pendingTransactions().length}`, pendingTransactions().length ? 'Requires review' : 'No pending items', 'amber')}
    </div>
    <div class="dashboard-columns"><section class="admin-panel"><div class="panel-heading"><div><p class="admin-eyebrow">LATEST ACTIVITY</p><h2>Recent transactions</h2></div><button class="admin-text-button" data-page="transactions">View all →</button></div>${recent.length ? renderTransactionTable(recent, false) : emptyState('No transactions yet', 'Recorded activity will appear here.')}</section><section class="admin-panel"><div class="panel-heading"><div><p class="admin-eyebrow">ACCOUNT HEALTH</p><h2>User accounts</h2></div><button class="admin-text-button" data-page="users">Manage →</button></div><div class="health-summary"><div><span>Active accounts</span><strong>${metrics.activeUsers}</strong><div class="health-track"><i style="width:${metrics.totalUsers ? Math.round(metrics.activeUsers / metrics.totalUsers * 100) : 0}%"></i></div></div><div><span>Suspended</span><strong>${metrics.lockedUsers}</strong><div class="health-track red"><i style="width:${metrics.totalUsers ? Math.round(metrics.lockedUsers / metrics.totalUsers * 100) : 0}%"></i></div></div></div><div class="mini-user-list">${state.users.slice(0, 4).map(user => `<div class="mini-user"><span class="table-avatar">${escapeHTML((user.name || '?').slice(0, 1).toUpperCase())}</span><span><strong>${escapeHTML(user.name)}</strong><small>${escapeHTML(user.email)}</small></span><b class="status-pill ${user.status === 'Active' ? 'status-success' : 'status-failed'}">${escapeHTML(user.status)}</b></div>`).join('') || emptyState('No accounts', 'User accounts will appear here.')}</div></section></div>
    <div class="admin-footnote">Transaction totals reflect records in the current API. Airtime, data, crypto and payment provider feeds may be incomplete until connected.</div>`
}

function timeGreeting() {
  const hour = new Date().getHours()
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
}

function renderUsers() {
  const users = state.users.map(user => ({ ...user, phone: user.phone || '—' }))
  return `${pageHeading('ACCOUNT MANAGEMENT', 'Users', 'Search, review and manage customer accounts.', `<span class="record-count">${users.length} accounts</span>`)}
    <section class="admin-panel table-panel"><div class="table-toolbar"><label class="search-control"><span>⌕</span><input id="table-search" type="search" placeholder="Search name, email or phone" value="${escapeHTML(state.query)}" /></label><select id="status-filter" class="admin-select"><option value="all">All statuses</option><option value="Active" ${state.statusFilter === 'Active' ? 'selected' : ''}>Active</option><option value="Locked" ${state.statusFilter === 'Locked' ? 'selected' : ''}>Suspended</option></select></div><div id="table-results">${renderUserTable(users)}</div></section>`
}

function renderUserTable(users) {
  const filtered = users.filter(user => {
    const text = `${user.name} ${user.email} ${user.phone}`.toLowerCase()
    return text.includes(state.query.toLowerCase()) && (state.statusFilter === 'all' || user.status === state.statusFilter)
  })
  const pageRows = paginate(filtered)
  return `<div class="table-scroll"><table><thead><tr><th>User</th><th>Phone</th><th>Wallet balance</th><th>Status</th><th>Date joined</th><th>Actions</th></tr></thead><tbody>${pageRows.rows.map(user => `<tr><td><div class="table-user"><span class="table-avatar">${escapeHTML((user.name || '?').slice(0, 1).toUpperCase())}</span><span><strong>${escapeHTML(user.name)}</strong><small>${escapeHTML(user.email)}</small></span></div></td><td>${escapeHTML(user.phone || '—')}</td><td class="amount-cell">${money(user.balance)}</td><td>${statusPill(user.status)}</td><td>${formatDate(user.joined)}</td><td><div class="row-actions"><button class="table-action" data-action="user-view" data-id="${escapeHTML(user.id)}">View</button><button class="table-action ${user.status === 'Active' ? 'danger' : 'positive'}" data-action="user-toggle" data-id="${escapeHTML(user.id)}" data-locked="${user.status !== 'Locked'}">${user.status === 'Active' ? 'Suspend' : 'Activate'}</button></div></td></tr>`).join('') || `<tr><td colspan="6">${emptyState('No matching users', 'Try a different search or status filter.')}</td></tr>`}</tbody></table></div>${pagination(pageRows, filtered.length)}`
}

function renderWallets() {
  return `${pageHeading('WALLET OVERSIGHT', 'Wallets', 'Review balances and wallet movement. Balance changes require an audited request.', '<span class="secure-label">◈ READ-ONLY BALANCES</span>')}
    <div class="callout callout-info"><b>Balance safety</b><span>Balances cannot be edited here. Submit a reasoned adjustment request to create an audit record; actual balance changes must be performed by an authorized backend workflow.</span></div>
    <section class="admin-panel table-panel"><div class="table-toolbar"><label class="search-control"><span>⌕</span><input id="table-search" type="search" placeholder="Search users" value="${escapeHTML(state.query)}" /></label><span class="record-count">${state.users.length} wallets</span></div><div id="table-results">${renderWalletTable()}</div></section>`
}

function walletRows() {
  return state.users.map(user => {
    const userTx = state.transactions.filter(tx => tx.userId === user.id)
    const deposits = userTx.filter(tx => tx.type === 'credit').reduce((sum, tx) => sum + Number(tx.amount || 0), 0)
    const withdrawals = userTx.filter(tx => tx.type === 'debit').reduce((sum, tx) => sum + Number(tx.amount || 0), 0)
    return { ...user, deposits, withdrawals, lastActivity: userTx[0]?.date || user.joined, userTx }
  })
}

function renderWalletTable() {
  const filtered = walletRows().filter(user => `${user.name} ${user.email}`.toLowerCase().includes(state.query.toLowerCase()))
  const pageRows = paginate(filtered)
  return `<div class="table-scroll"><table><thead><tr><th>User</th><th>Wallet balance</th><th>Total deposits</th><th>Total withdrawals</th><th>Last activity</th><th>Status</th><th>Actions</th></tr></thead><tbody>${pageRows.rows.map(user => `<tr><td><div class="table-user"><span class="table-avatar">${escapeHTML((user.name || '?').slice(0, 1).toUpperCase())}</span><span><strong>${escapeHTML(user.name)}</strong><small>${escapeHTML(user.email)}</small></span></div></td><td class="amount-cell">${money(user.balance)}</td><td>${money(user.deposits)}</td><td>${money(user.withdrawals)}</td><td>${formatDate(user.lastActivity)}</td><td>${statusPill(user.status)}</td><td><div class="row-actions"><button class="table-action" data-action="wallet-history" data-id="${escapeHTML(user.id)}">History</button><button class="table-action" data-action="wallet-adjust" data-id="${escapeHTML(user.id)}">Request adjustment</button></div></td></tr>`).join('') || `<tr><td colspan="7">${emptyState('No wallets found', 'Try another search.')}</td></tr>`}</tbody></table></div>${pagination(pageRows, filtered.length)}`
}

function demoOrLive(key, pattern) {
  const live = matchingTransactions(pattern)
  if (!live.length) return { rows: demoOperations[key], demo: true }
  return { rows: live.map(transaction => normalizeTransaction(transaction, key)), demo: false }
}

function normalizeTransaction(transaction, key) {
  const user = state.users.find(item => item.id === transaction.userId)
  const status = normalizeStatus(transaction.status)
  const base = { id: transaction.id, user: user?.name || 'Unknown user', amount: Number(transaction.amount || 0), reference: transaction.reference || transaction.id, status, date: transaction.date || transaction.createdAt }
  if (key === 'payments') return { ...base, method: transaction.method || transaction.category || 'Wallet' }
  if (key === 'airtime' || key === 'data') return { ...base, network: transaction.network || '—', phone: transaction.phone || '—', plan: transaction.plan || transaction.title || '—' }
  return { ...base, amount: transaction.asset ? `${transaction.amount} ${transaction.asset}` : `${transaction.amount} units`, asset: transaction.asset || '—', side: transaction.side || transaction.title || '—', price: transaction.price || 0, total: Number(transaction.total || transaction.amount || 0) }
}

function renderOperations(key) {
  const config = {
    payments: { title: 'Payments', eyebrow: 'PAYMENT MONITORING', description: 'Track payment references and provider outcomes.', pattern: /payment|paystack|funding/, columns: [['reference', 'Transaction reference'], ['user', 'User'], ['amount', 'Amount'], ['method', 'Payment method'], ['date', 'Date'], ['status', 'Status']] },
    airtime: { title: 'Airtime', eyebrow: 'AIRTIME SALES', description: 'Review mobile top-ups across supported networks.', pattern: /airtime/, columns: [['user', 'User'], ['network', 'Network'], ['phone', 'Phone number'], ['amount', 'Amount'], ['reference', 'Reference'], ['date', 'Date'], ['status', 'Status']] },
    data: { title: 'Data subscriptions', eyebrow: 'DATA SALES', description: 'Review mobile data bundle purchases and fulfillment.', pattern: /data bundle|data purchase|\bdata\b/, columns: [['user', 'User'], ['network', 'Network'], ['phone', 'Phone number'], ['plan', 'Data plan'], ['amount', 'Amount'], ['reference', 'Reference'], ['date', 'Date'], ['status', 'Status']] },
    crypto: { title: 'Crypto activity', eyebrow: 'DIGITAL ASSETS', description: 'Monitor crypto activity. A live provider feed is not connected.', pattern: /crypto|bitcoin|\bbtc\b|ethereum|\beth\b|\busdt\b/, columns: [['user', 'User'], ['asset', 'Asset'], ['side', 'Buy / sell'], ['amount', 'Amount'], ['price', 'Price'], ['total', 'Total value'], ['reference', 'Reference'], ['status', 'Status'], ['date', 'Date']] }
  }[key]
  const result = demoOrLive(key, config.pattern)
  const rows = filterRows(result.rows)
  return `${pageHeading(config.eyebrow, config.title, config.description, result.demo ? '<span class="demo-badge">DEMO DATA</span>' : '<span class="live-badge">LIVE API RECORDS</span>')}
    ${key === 'payments' ? '<div class="callout callout-info"><b>Paystack integration point</b><span>Provider initialization and verification belong on the backend. No secret keys are used by this admin interface.</span></div>' : ''}
    ${result.demo ? '<div class="callout callout-demo"><b>Sample operations</b><span>These fixtures are isolated in admin-demo-data.js and are not actual customer transactions.</span></div>' : ''}
    <section class="admin-panel table-panel"><div class="table-toolbar"><label class="search-control"><span>⌕</span><input id="table-search" type="search" placeholder="Search records" value="${escapeHTML(state.query)}" /></label><select id="status-filter" class="admin-select"><option value="all">All statuses</option>${['Successful', 'Pending', 'Failed'].map(status => `<option ${state.statusFilter === status ? 'selected' : ''}>${status}</option>`).join('')}</select><span class="record-count">${rows.length} records</span></div><div id="table-results">${renderGenericTable(rows, config.columns)}</div></section>`
}

function renderTransactions() {
  const rows = filterRows(state.transactions.map(tx => {
    const user = state.users.find(item => item.id === tx.userId)
    return { ...tx, user: user?.name || 'Unknown user', reference: tx.reference || tx.id, date: tx.date || tx.createdAt, type: tx.category || tx.title || tx.type, status: normalizeStatus(tx.status) }
  }))
  return `${pageHeading('LEDGER REVIEW', 'Transactions', 'Search and filter recorded platform transactions.', '<span class="live-badge">LIVE API RECORDS</span>')}
    <section class="admin-panel table-panel"><div class="table-toolbar table-toolbar-wide"><label class="search-control"><span>⌕</span><input id="table-search" type="search" placeholder="Search ID, user or reference" value="${escapeHTML(state.query)}" /></label><select id="type-filter" class="admin-select"><option value="all">All types</option>${[...new Set(rows.map(row => row.type))].map(type => `<option ${state.typeFilter === type ? 'selected' : ''}>${escapeHTML(type)}</option>`).join('')}</select><select id="status-filter" class="admin-select"><option value="all">All statuses</option>${['Successful', 'Pending', 'Failed'].map(status => `<option ${state.statusFilter === status ? 'selected' : ''}>${status}</option>`).join('')}</select><label class="date-filter"><span>From</span><input id="date-from" type="date" value="${state.dateFrom}" /></label><label class="date-filter"><span>To</span><input id="date-to" type="date" value="${state.dateTo}" /></label></div><div id="table-results">${renderTransactionTable(rows, true)}</div></section>`
}

function renderTransactionTable(rows, withPagination = true) {
  const pageRows = withPagination ? paginate(rows) : { rows, current: 1, pages: 1, start: rows.length ? 1 : 0 }
  return `<div class="table-scroll"><table><thead><tr><th>Transaction ID</th><th>User</th><th>Type</th><th>Amount</th><th>Date</th><th>Reference</th><th>Status</th></tr></thead><tbody>${pageRows.rows.map(tx => `<tr><td class="mono-cell">${escapeHTML(tx.id)}</td><td>${escapeHTML(tx.user || 'Unknown user')}</td><td>${escapeHTML(tx.category || tx.type || tx.title || 'Transaction')}</td><td class="amount-cell">${money(tx.amount)}</td><td>${formatDate(tx.date || tx.createdAt)}</td><td class="mono-cell">${escapeHTML(tx.reference || tx.id)}</td><td>${statusPill(tx.status)}</td></tr>`).join('') || `<tr><td colspan="7">${emptyState('No transactions found', 'There are no matching API records.')}</td></tr>`}</tbody></table></div>${withPagination ? pagination(pageRows, rows.length) : ''}`
}

function renderPending() {
  const pending = pendingTransactions()
  const demo = pending.length === 0
  return `${pageHeading('EXCEPTIONS QUEUE', 'Pending transactions', 'Review incomplete activity without bypassing provider verification.', demo ? '<span class="demo-badge">DEMO EXAMPLE</span>' : `<span class="record-count">${pending.length} pending</span>`)}
    <div class="callout callout-warning"><b>Provider confirmation required</b><span>Never mark a transaction successful manually. The backend must verify its payment provider or service-provider result before changing its status.</span></div>
    ${demo ? '<div class="callout callout-demo"><b>Sample queue item</b><span>No pending API transactions are currently recorded; this example is not a live customer transaction.</span></div>' : ''}
    <section class="admin-panel table-panel"><div id="table-results">${renderPendingTable()}</div></section>`
}

function renderPendingTable() {
  const pending = pendingTransactions().map(tx => ({ ...tx, user: state.users.find(user => user.id === tx.userId)?.name || 'Unknown user', type: tx.category || tx.title || tx.type, date: tx.date || tx.createdAt }))
  const rows = filterRows(pending.length ? pending : [{ id: 'DEMO-REV-041', user: 'Sample customer', amount: 18200, type: 'Payment verification', date: new Date().toISOString(), status: 'Pending', demo: true }])
  const pageRows = paginate(rows)
  return `<div class="table-scroll"><table><thead><tr><th>Transaction</th><th>User</th><th>Amount</th><th>Type</th><th>Date</th><th>Current status</th><th>Action</th></tr></thead><tbody>${pageRows.rows.map(tx => `<tr><td class="mono-cell">${escapeHTML(tx.id)}</td><td>${escapeHTML(tx.user)}</td><td class="amount-cell">${money(tx.amount)}</td><td>${escapeHTML(tx.type)}</td><td>${formatDate(tx.date)}</td><td>${statusPill(tx.status)}</td><td><button class="table-action" data-action="transaction-review" data-id="${escapeHTML(tx.id)}" data-demo="${Boolean(tx.demo)}">Review</button></td></tr>`).join('') || `<tr><td colspan="7">${emptyState('No pending transactions', 'Nothing currently requires review.')}</td></tr>`}</tbody></table></div>${pagination(pageRows, rows.length)}`
}

function renderNotifications() {
  return `${pageHeading('CUSTOMER COMMUNICATION', 'Notifications', 'Compose a notification preview for a selected audience.', '<span class="demo-badge">DEMO SEND</span>')}
    <div class="callout callout-demo"><b>Preview mode</b><span>Sending is not connected to a delivery provider. Submitting creates an admin audit entry and an in-session preview only; no user is contacted.</span></div>
    <div class="notification-grid"><section class="admin-panel form-panel"><div class="panel-heading"><div><p class="admin-eyebrow">COMPOSE</p><h2>New notification</h2></div></div><form id="notification-form" class="admin-form"><label for="notification-title">Title</label><input id="notification-title" name="title" required maxlength="90" placeholder="e.g. Scheduled maintenance" /><label for="notification-message">Message</label><textarea id="notification-message" name="message" required maxlength="500" rows="5" placeholder="Write a clear message for your users"></textarea><label for="notification-audience">Target audience</label><select id="notification-audience" name="audience" class="admin-select"><option>All Users</option><option>Active Users</option><option>Selected User</option></select><div id="notification-user-wrap" hidden><label for="notification-user">Select user</label><select id="notification-user" name="userId" class="admin-select">${state.users.map(user => `<option value="${escapeHTML(user.id)}">${escapeHTML(user.name)} · ${escapeHTML(user.email)}</option>`).join('')}</select></div><button class="admin-primary-button" type="submit">Create demo preview <span>→</span></button></form></section><section class="admin-panel"><div class="panel-heading"><div><p class="admin-eyebrow">THIS SESSION</p><h2>Recent previews</h2></div><span class="record-count">${state.notifications.length}</span></div><div class="notification-list">${state.notifications.map(item => `<article class="notification-preview"><div><b>${escapeHTML(item.title)}</b><span>${escapeHTML(item.audience)} · ${formatDate(item.date)}</span></div><p>${escapeHTML(item.message)}</p></article>`).join('') || emptyState('No previews created', 'Your demo previews will be listed here.')}</div></section></div>`
}

function renderSettings() {
  const settings = state.demoSettings
  return `${pageHeading('ADMINISTRATION', 'Settings', 'Manage platform defaults and administrator security.', '<span class="demo-badge">PLATFORM SETTINGS DEMO</span>')}
    <div class="callout callout-demo"><b>Configuration preview</b><span>Platform and transaction settings below are session-only and do not affect live transaction processing.</span></div>
    <div class="settings-grid"><section class="admin-panel form-panel"><div class="panel-heading"><div><p class="admin-eyebrow">PLATFORM</p><h2>Platform settings</h2></div></div><form id="platform-settings-form" class="admin-form settings-form"><label for="setting-name">Platform name</label><input id="setting-name" name="platformName" value="${escapeHTML(settings.platformName)}" required /><label for="setting-email">Support email</label><input id="setting-email" name="supportEmail" type="email" value="${escapeHTML(settings.supportEmail)}" required /><label for="setting-phone">Support phone</label><input id="setting-phone" name="supportPhone" value="${escapeHTML(settings.supportPhone)}" required /><label for="setting-currency">Currency</label><select id="setting-currency" name="currency" class="admin-select"><option ${settings.currency === 'NGN' ? 'selected' : ''}>NGN</option><option ${settings.currency === 'USD' ? 'selected' : ''}>USD</option></select><div class="form-divider"></div><p class="admin-eyebrow">TRANSACTION LIMITS</p><label for="setting-min">Minimum deposit</label><input id="setting-min" name="minimumDeposit" type="number" min="1" value="${settings.minimumDeposit}" /><label for="setting-max">Maximum deposit</label><input id="setting-max" name="maximumDeposit" type="number" min="1" value="${settings.maximumDeposit}" /><label for="setting-withdraw">Withdrawal limit</label><input id="setting-withdraw" name="withdrawalLimit" type="number" min="1" value="${settings.withdrawalLimit}" /><label for="setting-fee">Transaction fee (%)</label><input id="setting-fee" name="transactionFee" type="number" min="0" step="0.01" value="${settings.transactionFee}" /><button class="admin-primary-button" type="submit">Save demo settings <span>→</span></button></form></section>
    <div class="settings-stack"><section class="admin-panel form-panel"><div class="panel-heading"><div><p class="admin-eyebrow">CREDENTIALS</p><h2>Change admin password</h2></div></div><form id="admin-password-form" class="admin-form"><label for="current-password">Current password</label><input id="current-password" name="currentPassword" type="password" autocomplete="current-password" required /><label for="new-password">New password</label><input id="new-password" name="newPassword" type="password" autocomplete="new-password" minlength="12" required /><small class="form-hint">Use at least 12 characters. Passwords are verified and hashed on the server.</small><button class="admin-secondary-button" type="submit">Update password</button></form></section><section class="admin-panel form-panel"><div class="panel-heading"><div><p class="admin-eyebrow">SESSION SECURITY</p><h2>Two-factor authentication</h2></div><span class="demo-badge">NOT ENFORCED</span></div><div class="setting-row"><div><strong>Two-factor authentication</strong><small>This switch is a UI preview only; server-side MFA is not configured.</small></div><label class="admin-switch"><input id="two-factor-switch" type="checkbox" ${settings.twoFactor ? 'checked' : ''} /><span></span></label></div><div class="form-divider"></div><div class="setting-row"><div><strong>Active session</strong><small>This browser · token held in memory</small></div><span class="status-pill status-success">Current</span></div><div class="setting-row"><div><strong>Other sessions</strong><small>Revocation requires a server-side session registry.</small></div><button class="table-action" data-action="session-info" disabled>Unavailable</button></div></section></div></div>`
}

function renderAudit() {
  return `${pageHeading('SECURITY & COMPLIANCE', 'Admin audit log', 'Server-recorded administrative actions and related resources.', '<span class="secure-label">◈ SERVER RECORDED</span>')}
    <section class="admin-panel table-panel"><div class="table-toolbar"><label class="search-control"><span>⌕</span><input id="table-search" type="search" placeholder="Search action, admin or related record" value="${escapeHTML(state.query)}" /></label><span class="record-count">${state.audit.length} entries</span></div><div id="table-results">${renderAuditTable()}</div></section>`
}

function renderAuditTable() {
  const matches = state.audit.filter(log => `${log.adminEmail} ${log.admin} ${log.action} ${log.related} ${log.description}`.toLowerCase().includes(state.query.toLowerCase()))
  const pageRows = paginate(matches)
  return `<div class="table-scroll"><table><thead><tr><th>Admin</th><th>Action</th><th>Date / time</th><th>Related record</th><th>Description</th></tr></thead><tbody>${pageRows.rows.map(log => `<tr><td>${escapeHTML(log.adminEmail || log.admin || 'Administrator')}</td><td><span class="audit-action">${escapeHTML(log.action)}</span></td><td>${formatDate(log.createdAt || log.date)}</td><td class="mono-cell">${escapeHTML(log.related || log.relatedId || '—')}</td><td class="audit-description">${escapeHTML(log.description || '—')}</td></tr>`).join('') || `<tr><td colspan="5">${emptyState('No audit entries', 'Administrative actions will be recorded here.')}</td></tr>`}</tbody></table></div>${pagination(pageRows, matches.length)}`
}

function renderGenericTable(rows, columns) {
  const pageRows = paginate(rows)
  return `<div class="table-scroll"><table><thead><tr>${columns.map(([, title]) => `<th>${title}</th>`).join('')}</tr></thead><tbody>${pageRows.rows.map(row => `<tr>${columns.map(([key]) => `<td>${key === 'amount' && typeof row[key] === 'string' ? `<span class="amount-cell">${escapeHTML(row[key])}</span>` : key === 'amount' || key === 'total' || key === 'price' ? `<span class="amount-cell">${money(row[key])}</span>` : key === 'date' ? formatDate(row[key]) : key === 'status' ? statusPill(row[key]) : key === 'reference' || key === 'id' ? `<span class="mono-cell">${escapeHTML(row[key] || row.id)}</span>` : escapeHTML(row[key] || '—')}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${columns.length}">${emptyState('No records found', 'Try a different search or status filter.')}</td></tr>`}</tbody></table></div>${pagination(pageRows, rows.length)}`
}

function filterRows(rows) {
  return rows.filter(row => {
    const text = Object.values(row).join(' ').toLowerCase()
    const date = String(row.date || row.createdAt || '').slice(0, 10)
    return text.includes(state.query.toLowerCase()) && (state.statusFilter === 'all' || normalizeStatus(row.status) === state.statusFilter) && (state.typeFilter === 'all' || (row.type || row.category || row.title) === state.typeFilter) && (!state.dateFrom || date >= state.dateFrom) && (!state.dateTo || date <= state.dateTo)
  })
}

function normalizeStatus(status) {
  const value = String(status || '').toLowerCase()
  if (value.includes('success') || value === 'complete' || value === 'completed') return 'Successful'
  if (value.includes('fail') || value.includes('declin')) return 'Failed'
  if (value.includes('pending') || value.includes('process') || value.includes('review')) return 'Pending'
  return status || 'Recorded'
}

function statusPill(status) {
  const normalized = normalizeStatus(status)
  const tone = normalized === 'Successful' || normalized === 'Active' ? 'status-success' : normalized === 'Failed' || normalized === 'Locked' ? 'status-failed' : normalized === 'Pending' ? 'status-pending' : 'status-neutral'
  return `<span class="status-pill ${tone}">${escapeHTML(normalized)}</span>`
}

function paginate(rows) {
  const pages = Math.max(1, Math.ceil(rows.length / state.pageSize))
  state.pageNumber = Math.min(state.pageNumber, pages)
  const start = (state.pageNumber - 1) * state.pageSize
  return { rows: rows.slice(start, start + state.pageSize), current: state.pageNumber, pages, start: rows.length ? start + 1 : 0 }
}

function pagination(page, total) {
  if (total <= state.pageSize) return `<div class="table-footer"><span>Showing ${page.start}–${Math.min(page.start + state.pageSize - 1, total)} of ${total}</span></div>`
  return `<div class="table-footer"><span>Showing ${page.start}–${Math.min(page.start + state.pageSize - 1, total)} of ${total}</span><div><button data-action="page-prev" ${page.current <= 1 ? 'disabled' : ''}>←</button><span>${page.current} / ${page.pages}</span><button data-action="page-next" ${page.current >= page.pages ? 'disabled' : ''}>→</button></div></div>`
}

function emptyState(title, description) {
  return `<div class="empty-state"><span>○</span><strong>${title}</strong><small>${description}</small></div>`
}

function renderUserModal(user) {
  const activity = user.transactions || state.transactions.filter(tx => tx.userId === user.id)
  const buckets = [
    ['Transaction history', activity],
    ['Payment history', activity.filter(tx => /payment|paystack|funding/i.test(classify(tx)))],
    ['Airtime purchases', activity.filter(tx => /airtime/i.test(classify(tx)))],
    ['Data purchases', activity.filter(tx => /data/i.test(classify(tx)))],
    ['Crypto activity', activity.filter(tx => /crypto|btc|bitcoin|eth|ethereum|usdt/i.test(classify(tx)))]
  ]
  return `<div class="admin-modal-backdrop" data-action="modal-close"><section class="admin-user-modal" role="dialog" aria-modal="true" aria-labelledby="user-modal-title"><header><div><p class="admin-eyebrow">CUSTOMER RECORD</p><h2 id="user-modal-title">${escapeHTML(user.name || user.fullName)}</h2><small>${escapeHTML(user.email)}</small></div><button class="admin-icon-button" data-action="modal-close" aria-label="Close">×</button></header><div class="admin-detail-grid">${field('Phone', user.phone)}${field('Account status', user.status)}${field('Wallet balance', money(user.balance))}${field('Date joined', formatDate(user.joined || user.createdAt))}${field('Account tier', user.tier)}</div><div class="modal-history">${buckets.map(([title, items]) => `<section><h3>${title}<span>${items.length}</span></h3>${items.length ? `<div class="modal-activity-list">${items.slice(0, 6).map(tx => `<div><span><b>${escapeHTML(tx.title || tx.category || tx.type || 'Transaction')}</b><small>${formatDate(tx.date || tx.createdAt)} · ${escapeHTML(tx.status || 'Recorded')}</small></span><strong>${money(tx.amount)}</strong></div>`).join('')}</div>` : '<small class="muted-copy">No activity recorded.</small>'}</section>`).join('')}</div><footer><button class="admin-secondary-button" data-action="modal-close">Close profile</button></footer></section></div>`
}

async function openUser(userId) {
  try {
    const result = await adminRequest(`/api/admin/users/${encodeURIComponent(userId)}`)
    state.selectedUser = result.user
  } catch (error) {
    const user = state.users.find(item => item.id === userId)
    state.selectedUser = user ? { ...user, transactions: state.transactions.filter(tx => tx.userId === userId) } : null
    notify(error.message, 'error')
  }
  renderShell()
}

async function setUserLocked(button) {
  const userId = button.dataset.id
  const locked = button.dataset.locked === 'true'
  if (!window.confirm(`${locked ? 'Suspend' : 'Activate'} this user account?`)) return
  button.disabled = true
  try {
    const result = await adminRequest(`/api/admin/users/${encodeURIComponent(userId)}/status`, { method: 'PATCH', body: JSON.stringify({ locked }) })
    const index = state.users.findIndex(user => user.id === userId)
    if (index >= 0) state.users[index] = result.user
    state.overview.metrics.activeUsers += locked ? -1 : 1
    state.overview.metrics.lockedUsers += locked ? 1 : -1
    state.pageNumber = 1
    renderShell()
    notify(`User ${locked ? 'suspended' : 'activated'}.`)
  } catch (error) {
    button.disabled = false
    notify(error.message, 'error')
  }
}

async function recordAudit(action, description, related = '') {
  try {
    const result = await adminRequest('/api/admin/audit', { method: 'POST', body: JSON.stringify({ action, description, related }) })
    if (result.log) state.audit.unshift(result.log)
    return true
  } catch (error) {
    console.error('Admin audit write failed:', error)
    return false
  }
}

function renderModal(title, description, content) {
  root.querySelector('.admin-layout').insertAdjacentHTML('beforeend', `<div class="admin-modal-backdrop" data-action="modal-close"><section class="admin-action-modal" role="dialog" aria-modal="true" aria-labelledby="action-modal-title"><header><div><p class="admin-eyebrow">ADMIN ACTION</p><h2 id="action-modal-title">${title}</h2></div><button class="admin-icon-button" data-action="modal-close" aria-label="Close">×</button></header><p class="modal-copy">${description}</p>${content}</section></div>`)
}

function bindShellEvents() {
  root.onclick = handleClick
  root.oninput = event => {
    if (event.target.id !== 'table-search') return
    state.query = event.target.value
    state.pageNumber = 1
    updateTableResults()
  }
  root.onchange = event => {
    const controls = { 'status-filter': 'statusFilter', 'type-filter': 'typeFilter', 'date-from': 'dateFrom', 'date-to': 'dateTo' }
    if (controls[event.target.id]) {
      state[controls[event.target.id]] = event.target.value
      state.pageNumber = 1
      updateTableResults()
    }
    if (event.target.id === 'notification-audience') root.querySelector('#notification-user-wrap').hidden = event.target.value !== 'Selected User'
    if (event.target.id === 'two-factor-switch') {
      state.demoSettings.twoFactor = event.target.checked
      recordAudit('Demo security setting changed', `Two-factor preview set to ${event.target.checked ? 'on' : 'off'}.`, state.admin.email)
      notify('Demo setting updated for this session.')
    }
  }
  root.onsubmit = handleForm
}

function updateTableResults() {
  const host = root.querySelector('#table-results')
  if (!host) return
  if (state.page === 'users') host.innerHTML = renderUserTable(state.users)
  else if (state.page === 'transactions') host.innerHTML = renderTransactionTable(filterRows(state.transactions.map(tx => ({ ...tx, user: state.users.find(user => user.id === tx.userId)?.name || 'Unknown user', reference: tx.reference || tx.id, date: tx.date || tx.createdAt, type: tx.category || tx.title || tx.type, status: normalizeStatus(tx.status) }))), true)
  else if (state.page === 'wallets') host.innerHTML = renderWalletTable()
  else if (['payments', 'airtime', 'data', 'crypto'].includes(state.page)) {
    const meta = { payments: ['payments', /payment|paystack|funding/, [['reference','Transaction reference'],['user','User'],['amount','Amount'],['method','Payment method'],['date','Date'],['status','Status']]], airtime: ['airtime', /airtime/, [['user','User'],['network','Network'],['phone','Phone number'],['amount','Amount'],['reference','Reference'],['date','Date'],['status','Status']]], data: ['data', /data bundle|data purchase|\bdata\b/, [['user','User'],['network','Network'],['phone','Phone number'],['plan','Data plan'],['amount','Amount'],['reference','Reference'],['date','Date'],['status','Status']]], crypto: ['crypto', /crypto|bitcoin|\bbtc\b|ethereum|\beth\b|\busdt\b/, [['user','User'],['asset','Asset'],['side','Buy / sell'],['amount','Amount'],['price','Price'],['total','Total value'],['reference','Reference'],['status','Status'],['date','Date']]] }[state.page]
    const source = demoOrLive(meta[0], meta[1]).rows
    host.innerHTML = renderGenericTable(filterRows(source), meta[2])
  } else if (state.page === 'audit') host.innerHTML = renderAuditTable()
  else if (state.page === 'pending') host.innerHTML = renderPendingTable()
}

async function handleClick(event) {
  const target = event.target.closest('[data-action], [data-page]')
  if (!target) return
  if (target.dataset.page) {
    state.page = target.dataset.page
    state.query = ''
    state.statusFilter = 'all'
    state.typeFilter = 'all'
    state.dateFrom = ''
    state.dateTo = ''
    state.pageNumber = 1
    state.sidebarOpen = false
    renderShell()
    return
  }
  const action = target.dataset.action
  if (action === 'sidebar-toggle') { state.sidebarOpen = true; root.querySelector('.admin-layout').classList.add('sidebar-open') }
  if (action === 'sidebar-close') { state.sidebarOpen = false; root.querySelector('.admin-layout').classList.remove('sidebar-open') }
  if (action === 'logout') { window.history.replaceState({}, '', '/admin/login'); showLogin(); return }
  if (action === 'refresh') {
    target.disabled = true
    try { await loadWorkspace(); renderShell(); notify('Admin data refreshed.') } catch (error) { target.disabled = false; notify(error.message, 'error') }
  }
  if (action === 'user-view') await openUser(target.dataset.id)
  if (action === 'user-toggle') await setUserLocked(target)
  if (action === 'wallet-adjust') {
    const user = state.users.find(item => item.id === target.dataset.id)
    renderModal('Request wallet adjustment', `This will not change ${escapeHTML(user?.name || 'the user')}'s balance. A reasoned request will be added to the server audit log for an authorized follow-up.`, `<form id="wallet-adjust-form" class="admin-form" data-user-id="${escapeHTML(target.dataset.id)}"><label for="adjustment-amount">Requested amount (NGN)</label><input id="adjustment-amount" name="amount" type="number" min="1" required /><label for="adjustment-direction">Direction</label><select id="adjustment-direction" name="direction" class="admin-select"><option>Credit</option><option>Debit</option></select><label for="adjustment-reason">Reason</label><textarea id="adjustment-reason" name="reason" rows="4" minlength="10" required placeholder="Explain the supporting evidence and reason"></textarea><button class="admin-primary-button" type="submit">Record adjustment request</button></form>`)
  }
  if (action === 'wallet-history') await openUser(target.dataset.id)
  if (action === 'modal-close' && (event.target === target || target.closest('.admin-icon-button') || target.closest('.admin-secondary-button'))) { state.selectedUser = null; renderShell() }
  if (action === 'transaction-review') {
    const demo = target.dataset.demo === 'true'
    if (!demo && !await recordAudit('Transaction reviewed', `Reviewed pending transaction ${target.dataset.id}; no status change was made.`, target.dataset.id)) return notify('Review was not recorded in the audit log.', 'error')
    notify(demo ? 'Demo item reviewed. No transaction status was changed.' : 'Review recorded. Provider status was not changed.')
  }
  if (action === 'page-prev' || action === 'page-next') {
    state.pageNumber += action === 'page-prev' ? -1 : 1
    updateTableResults()
  }
}

async function handleForm(event) {
  const form = event.target
  if (!form.matches('form')) return
  event.preventDefault()
  const values = Object.fromEntries(new FormData(form).entries())
  const submit = form.querySelector('[type="submit"]')
  if (submit) submit.disabled = true
  try {
    if (form.id === 'wallet-adjust-form') {
      const description = `${values.direction} request of ${money(values.amount)}. Reason: ${values.reason.trim()}`
      const user = state.users.find(item => item.id === form.dataset.userId)
      if (!await recordAudit('Wallet adjustment requested', description, `${user?.name || form.dataset.userId} · ${form.dataset.userId}`)) throw new Error('Could not write the server audit record; no adjustment was made.')
      form.closest('.admin-modal-backdrop').remove()
      notify('Adjustment request recorded. Wallet balance is unchanged.')
    }
    if (form.id === 'notification-form') {
      const selected = state.users.find(user => user.id === values.userId)
      const audience = values.audience === 'Selected User' ? `${values.audience}: ${selected?.name || 'User'}` : values.audience
      const desc = `Demo notification preview for ${audience}: ${values.title.trim()}`
      if (!await recordAudit('Notification demo created', desc, selected?.id || audience)) throw new Error('Could not record this notification preview.')
      state.notifications.unshift({ title: values.title.trim(), message: values.message.trim(), audience, date: new Date().toISOString() })
      renderShell()
      notify('Demo preview created. No users were contacted.')
    }
    if (form.id === 'platform-settings-form') {
      for (const [key, value] of Object.entries(values)) state.demoSettings[key] = key === 'minimumDeposit' || key === 'maximumDeposit' || key === 'withdrawalLimit' || key === 'transactionFee' ? Number(value) : value
      if (!await recordAudit('Demo settings changed', 'Session-only platform and transaction settings were updated.', state.admin.email)) throw new Error('Settings were not recorded in the audit log.')
      renderShell()
      notify('Session-only demo settings saved.')
    }
    if (form.id === 'admin-password-form') {
      await adminRequest('/api/admin/security/password', { method: 'POST', body: JSON.stringify(values) })
      form.reset()
      notify('Admin password updated. Use the new password at your next sign in.')
    }
  } catch (error) {
    notify(error.message, 'error')
  } finally {
    if (submit?.isConnected) submit.disabled = false
  }
}

export function initializeAdminPanel(element) {
  root = element
  document.title = 'OGX Pay Admin | Operations'
  showLogin()
  window.addEventListener('popstate', () => {
    const path = window.location.pathname.replace(/\/$/, '')
    if (path === '/admin/dashboard' && state.token && state.admin) {
      renderShell()
      return
    }
    state.token = null
    state.admin = null
    if (path !== '/admin/login') window.history.replaceState({}, '', '/admin/login')
    showLogin()
  })
}