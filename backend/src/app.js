import express from 'express'
import cors from 'cors'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import authRoutes from './routes/auth.js'
import userRoutes from './routes/user.js'
import walletRoutes from './routes/wallet.js'
import savingsRoutes from './routes/savings.js'
import servicesRoutes from './routes/services.js'
import communityRoutes from './routes/community.js'
import adminRoutes from './routes/admin.js'

const app = express()
const frontendIndex = fileURLToPath(new URL('../../dist/index.html', import.meta.url))

app.use(cors())
app.use(express.json())

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'ogxpay-backend', time: new Date().toISOString() })
})

// Routes
app.use('/api/auth', authRoutes)
app.use('/api/user', userRoutes)
app.use('/api/wallet', walletRoutes)
app.use('/api/savings', savingsRoutes)
app.use('/api/services', servicesRoutes)
app.use('/api/community', communityRoutes)
app.use('/api/admin', adminRoutes)

if (existsSync(frontendIndex)) {
  const frontendDirectory = fileURLToPath(new URL('../../dist/', import.meta.url))
  app.use(express.static(frontendDirectory))
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next()
    res.sendFile(frontendIndex)
  })
} else if (process.env.NODE_ENV === 'production') {
  throw new Error('Production frontend build is missing. Run npm run build before starting the server.')
}

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' })
})

// Error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err)
  const status = Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 500
    ? err.statusCode
    : 500
  res.status(status).json({ error: status === 400 ? 'Invalid JSON request body' : 'Internal server error' })
})

export default app