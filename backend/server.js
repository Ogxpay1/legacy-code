import app from './src/app.js'
import database from './src/db/database.js'

const PORT = process.env.PORT || 5000

// Initialize database
database.load()

app.listen(PORT, () => {
  console.log('─'.repeat(40))
  console.log('  OGXpay Backend Server')
  console.log('─'.repeat(40))
  console.log(`  Running on: http://localhost:${PORT}`)
  console.log(`  Health:     http://localhost:${PORT}/api/health`)
  console.log('─'.repeat(40))
})