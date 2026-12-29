#!/bin/bash
# Auth test suite for OGXPay API

BASE_URL="http://localhost:5000/api"
PASS=0
FAIL=0

check() {
  local desc="$1"
  local expected="$2"
  local actual="$3"
  if [[ "$actual" == *"$expected"* ]]; then
    echo "✅ $desc"
    PASS=$((PASS + 1))
  else
    echo "❌ $desc — expected: $expected, got: ${actual:0:80}"
    FAIL=$((FAIL + 1))
  fi
}

echo "━━━ OGXPay API Smoke Test ━━━"

# Health check
HEALTH=$(curl -s http://localhost:4000/api/health)
check "Health endpoint" "ok" "$HEALTH"
echo "$HEALTH"

# 1. Register a new user
REG=$(curl -s -X POST http://localhost:4000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Test User","email":"api-test@ogxpay.com","password":"password123","phone":"+2348001234567"}')
echo "$REG" | head -c 300
echo
check_register=$(echo "$REG" | grep -o '"token"' | head -1)
echo "Register token present: $check_register"

# If register fails, try login with seed user
if [ -z "$check_register" ]; then
  echo "Register failed, trying seed login..."
  LOGIN=$(curl -s -X POST http://localhost:5000/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"ademola@ogxpay.com","password":"password123"}')
  echo "$LOGIN"
fi

# Extract token from register or login
TOKEN=$(echo "$LOGIN" | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
  # Try to get token from registration response
  TOKEN=$(echo "$REGISTER" | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
fi

if [ -z "$TOKEN" ]; then
  echo "❌ Failed to authenticate. Check server logs."
  exit 1
fi

echo "✅ Auth successful!"
echo ""
echo "Testing key API endpoints with $TOKEN..."

# Helper function to test endpoint
test_endpoint() {
  local name="$1"
  local method="$2"
  local url="$3"
  local data="$4"
  
  echo "── $name ──"
  if [ -n "$data" ]; then
    curl -s -X "$method" "http://localhost:5000$url" \
      -H "Content-Type: application/json" \
      -H "Authorization: Bearer $TOKEN" \
      -d "$data" | head -c 300
  else
    curl -s -X "$method" "http://localhost:5000$url" \
      -H "Authorization: Bearer $TOKEN" | head -c 300
  fi
  echo ""
  echo ""
}

# Test health endpoint
echo "═══ HEALTH CHECK ═══"
curl -s http://localhost:5000/health || echo "No /health endpoint"
echo ""
echo ""

# Login as demo user
echo "═══ LOGIN ═══"
LOGIN_RESPONSE=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ademola@ogxpay.com","password":"password123"}')
echo "$LOGIN_RESPONSE"
echo ""

# Extract token
TOKEN=$(echo "$LOGIN_RESPONSE" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{const j=JSON.parse(d);process.stdout.write(j.token||'')}catch(e){}})")
if [ -z "$TOKEN" ]; then
  echo "❌ Login failed - cannot extract token"
  exit 1
fi
echo "✓ Auth token acquired"
echo ""

# ── Test Wallet endpoints ─────────────────────────────────────
echo "═══ WALLET ENDPOINTS ═══"
echo "--- GET /api/wallet/balance ---"
curl -s http://localhost:5001/api/wallet/balance -H "Authorization: Bearer $TOKEN"
echo ""
echo "--- GET /api/wallet/transactions ---"
curl -s http://localhost:5001/api/wallet/transactions -H "Authorization: Bearer $TOKEN" | head -c 300
echo ""
echo "--- POST /api/wallet/fund (₦50,000) ---"
curl -s -X POST http://localhost:5001/api/wallet/fund \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"amount":50000}'
echo ""
echo "--- POST /api/wallet/transfer ---"
curl -s -X POST http://localhost:5001/api/wallet/transfer \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"recipient":"Test User","accountNumber":"1234567890","bank":"Test Bank","amount":5000,"note":"Rent"}'
echo ""
echo "--- GET /api/wallet/history ---"
curl -s http://localhost:5001/api/wallet/history -H "Authorization: Bearer $TOKEN"
echo ""
echo "--- GET /api/savings/goals ---"
curl -s http://localhost:5001/api/savings/goals -H "Authorization: Bearer $TOKEN"
echo ""
echo "--- GET /api/user/profile ---"
curl -s http://localhost:5001/api/user/profile -H "Authorization: Bearer $TOKEN"
echo ""
echo "--- GET /api/dashboard ---"
curl -s http://localhost:5001/api/dashboard -H "Authorization: Bearer $TOKEN"
echo ""
echo "--- GET /api/cards (virtual cards) ---"
curl -s http://localhost:5001/api/cards -H "Authorization: Bearer $TOKEN"
echo ""
echo "✅ Backend test complete!"
</write_to_file>
</write_to_file>
<write_to_file>
<path>backend/src/routes/dashboard.js</path>
<content>
import { Router } from 'express'
import db from '../db/database.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// GET /api/dashboard
router.get('/', requireAuth, (req, res) => {
  const userId = req.user.id

  const user = db.findOne('users', { id: userId })
  if (!user) return res.status(404).json({ error: 'User not found' })

  const transactions = db
    .findAll('transactions')
    .filter(t => t.userId === userId)
    .slice(0, 10)

  const savingsGoals = db.findAll('savingsGoals').filter(g => g.userId === userId)
  const virtualCards = db.findAll('virtualCards').filter(c => c.userId === userId)
  const paymentLinks = db.findAll('paymentLinks').filter(l => l.userId === userId)

  res.json({
    user,
    transactions,
    savingsGoals: savingsGoals,
    virtualCards: cards,
    paymentLinks
  })
})

export default router