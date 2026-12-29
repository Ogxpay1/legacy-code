import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const DATA_DIR = process.env.OGXPAY_DATA_DIR
  ? path.resolve(process.env.OGXPAY_DATA_DIR)
  : path.join(__dirname, '..', '..', 'data')
const DB_FILE = path.join(DATA_DIR, 'db.json')

const DEFAULT_DATA = {
  version: 1,
  users: [],
  sessions: [],
  transactions: [],
  goals: [],
  virtualCards: [],
  notifications: [],
  bills: [],
  subscriptions: [],
  favorites: [],
  paymentLinks: [],
  loanRequests: [],
  cashoutMethods: [],
  recurringTransfers: [],
  escrowTransactions: [],
  remittanceTransfers: [],
  savingsChallenges: [],
  referralCodes: [],
  securityLogs: []
}

let db = null

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
}

function load() {
  ensureDir()
  if (!fs.existsSync(DB_FILE)) {
    const initial = JSON.parse(JSON.stringify(DEFAULT_DATA))
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2))
    db = initial
    return db
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8')
    db = { ...DEFAULT_DATA, ...JSON.parse(raw) }
  } catch (err) {
    console.error('Failed to parse DB file, resetting:', err.message)
    db = JSON.parse(JSON.stringify(DEFAULT_DATA))
    save()
  }
  return db
}

function save() {
  ensureDir()
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2))
}

// ── Generic collection helpers ──────────────────────────────
function getCollection(name) {
  if (!db) load()
  if (!db[name]) db[name] = []
  return db[name]
}

function findById(name, id) {
  return getCollection(name).find(item => item.id === id) || null
}

function insert(name, item) {
  const col = getCollection(name)
  col.push(item)
  save()
  return item
}

function update(name, id, patch) {
  const col = getCollection(name)
  const idx = col.findIndex(item => item.id === id)
  if (idx === -1) return null
  col[idx] = { ...col[idx], ...patch }
  save()
  return col[idx]
}

function remove(name, id) {
  const col = getCollection(name)
  const idx = col.findIndex(item => item.id === id)
  if (idx === -1) return false
  col.splice(idx, 1)
  save()
  return true
}

function generateId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

function createNotification(userId, title, message, kind = 'payment') {
  return insert('notifications', {
    id: generateId('notif'),
    userId,
    title,
    message,
    kind,
    unread: true,
    read: false,
    createdAt: new Date().toISOString()
  })
}

function reset() {
  db = JSON.parse(JSON.stringify(DEFAULT_DATA))
  save()
  return db
}

export default {
  load,
  save,
  reset,
  getCollection,
  findById,
  insert,
  update,
  remove,
  generateId,
  createNotification,
  get db() {
    if (!db) load()
    return db
  }
}