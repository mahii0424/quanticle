# Week 2: Database & API Setup Guide

Follow these steps in order to set up and test Week 2 implementation.

## Step 1: Install Required Dependencies (15 minutes)

### 1.1 Navigate to frontend app
```bash
cd apps/web
```

### 1.2 Install database and ORM packages
```bash
npm install pg drizzle-orm drizzle-kit
npm install -D @types/pg
```

### 1.3 Verify installation
```bash
npm list pg drizzle-orm
# Should show versions installed
```

---

## Step 2: Database Setup (30 minutes)

### 2.1 Ensure .env.local is configured
```bash
cat .env.local | grep DATABASE_URL
# Should show your Neon PostgreSQL connection string
```

If not set, update `.env.local`:
```
DATABASE_URL=postgresql://user:password@ep-xxxxx.us-east-1.neon.tech/neondb?sslmode=require
```

### 2.2 Run database migrations
```bash
npm run db:push
```

**Expected output**:
```
✅ Applying migrations...
✅ Tables created successfully
- users table created
- protocols table created
- protocol_versions table created
- skills table created
- domain_templates table created
```

If you get an error, see Troubleshooting section below.

### 2.3 Verify tables were created
```bash
npm run db:studio
```

This opens Drizzle Studio at `http://localhost:5555`

- You should see 5 tables listed
- Each table should have proper columns
- Indexes should be visible

### 2.4 Seed domain templates (optional but recommended)
Create a simple seed script to populate domain templates:

```bash
# From apps/web directory
node -e "
const { db } = require('./lib/database');
const seed = async () => {
  console.log('Seeding templates...');
  // Will implement in Week 3
  console.log('Done!');
};
seed();
"
```

For now, you can seed manually via Drizzle Studio or skip it (will populate in Week 3).

---

## Step 3: Start Development Server (10 minutes)

### 3.1 In Terminal 1 (Frontend)
```bash
cd apps/web
npm run dev
```

Expected output:
```
> next dev

  ▲ Next.js 14.0.0
  - Local:        http://localhost:3000
  - Modules:      2.3 MB
```

### 3.2 In Terminal 2 (Optional - watch protocol-generator)
```bash
cd services/protocol-generator
npm run dev
```

### 3.3 Verify Ollama is still running
```bash
curl http://localhost:11434/api/tags
# Should return list of models
```

---

## Step 4: Test API Endpoints (20 minutes)

### 4.1 Health Check
Test that API is working:
```bash
curl http://localhost:3000/api/health
```

**Expected response**:
```json
{
  "success": true,
  "status": "healthy",
  "database": "connected",
  "timestamp": "2026-06-20T..."
}
```

### 4.2 List Protocols (Empty)
```bash
curl "http://localhost:3000/api/protocols?user_id=1"
```

**Expected response**:
```json
{
  "success": true,
  "data": []
}
```

### 4.3 Create Test User
We need a user first. For Week 2, manually insert via Drizzle Studio:

1. Open http://localhost:5555
2. Go to `users` table
3. Click "Add row"
4. Fill in:
   - email: test@example.com
   - name: Test User
   - subscriptionTier: free
   - created_at: NOW()
   - updated_at: NOW()
5. Save (note the ID, usually 1)

### 4.4 Create Protocol
```bash
curl -X POST http://localhost:3000/api/protocols \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": 1,
    "domain": "pcr",
    "title": "Test PCR Protocol",
    "user_prompt": "Generate a PCR protocol for amplifying a 500bp DNA fragment"
  }'
```

**Expected response**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "domain": "pcr",
    "title": "Test PCR Protocol",
    "status": "draft",
    "createdAt": "2026-06-20T..."
  }
}
```

### 4.5 List Protocols (With Data)
```bash
curl "http://localhost:3000/api/protocols?user_id=1"
```

**Expected response**:
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "domain": "pcr",
      "title": "Test PCR Protocol",
      "status": "draft",
      "createdAt": "2026-06-20T...",
      "updatedAt": "2026-06-20T..."
    }
  ]
}
```

### 4.6 Get Single Protocol
```bash
curl http://localhost:3000/api/protocols/1
```

**Expected response**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "domain": "pcr",
    "title": "Test PCR Protocol",
    "status": "draft",
    "generatedNotebook": {
      "cells": [],
      "metadata": {},
      "nbformat": 4,
      "nbformat_minor": 4
    },
    "createdAt": "2026-06-20T...",
    "updatedAt": "2026-06-20T..."
  }
}
```

### 4.7 Delete Protocol
```bash
curl -X DELETE http://localhost:3000/api/protocols/1
```

**Expected response**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "deleted": true
  }
}
```

### 4.8 Skills API
```bash
curl http://localhost:3000/api/skills
curl "http://localhost:3000/api/skills?domain=pcr"
```

Both should return `{"success": true, "data": []}` (no skills yet - populate in Week 3).

---

## Step 5: Verify TypeScript & Code Quality (10 minutes)

### 5.1 Type Check
```bash
npm run type-check
```

Expected: No errors

### 5.2 Lint Code
```bash
npm run lint
```

Expected: No errors or warnings

### 5.3 Format Code
```bash
npm run format
```

This ensures consistent code style.

---

## Step 6: Test in Browser (Optional, 10 minutes)

### 6.1 Open Frontend
Visit http://localhost:3000 in your browser

### 6.2 Open Browser Console
Press F12 to open DevTools, go to Console tab

### 6.3 Test API from Console
```javascript
// Test health endpoint
fetch('/api/health')
  .then(r => r.json())
  .then(console.log)

// Test protocols endpoint
fetch('/api/protocols?user_id=1')
  .then(r => r.json())
  .then(console.log)

// Create protocol
fetch('/api/protocols', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    user_id: 1,
    domain: 'pcr',
    title: 'Browser Test',
    user_prompt: 'Test protocol'
  })
})
  .then(r => r.json())
  .then(console.log)
```

All should return `{"success": true, ...}`

---

## Troubleshooting

### Issue: "DATABASE_URL is not set"
```
Error: DATABASE_URL environment variable is not set
```

**Solution**:
1. Check `.env.local` exists
2. Verify DATABASE_URL line
3. Make sure it's not commented out
4. Restart dev server after editing

### Issue: "connect ECONNREFUSED"
```
Error: connect ECONNREFUSED
```

**Solution**:
1. Verify Neon project is active (check neon.tech dashboard)
2. Check DATABASE_URL format is correct
3. Test connection: `psql $DATABASE_URL -c "SELECT 1"`
4. Check firewall allows port 5432

### Issue: Migration fails
```
Error: relation "users" already exists
```

**Solution** (development only):
```bash
npm run db:push -- --force
```

This will reset your database. Don't do this in production!

### Issue: "Module not found" errors
```
Error: Cannot find module 'drizzle-orm'
```

**Solution**:
```bash
rm -rf node_modules package-lock.json
npm install
```

### Issue: TypeScript errors in API routes
```
Error: Property 'db' is not assignable to type
```

**Solution**:
1. Check `lib/database/schema.ts` is correct
2. Run: `npm run type-check`
3. Make sure all imports are correct

### Issue: Port 3000 already in use
```
Error: listen EADDRINUSE :::3000
```

**Solution**:
```bash
# Find process using port 3000
lsof -i :3000

# Kill it
kill -9 <PID>

# Or use different port
npm run dev -- -p 3001
```

---

## Complete Setup Verification Checklist

- [ ] Dependencies installed (pg, drizzle-orm, drizzle-kit)
- [ ] DATABASE_URL in .env.local
- [ ] Migrations ran successfully (`npm run db:push`)
- [ ] 5 tables created in Drizzle Studio
- [ ] Frontend dev server running (`npm run dev`)
- [ ] Health check returns `success: true`
- [ ] Can create protocol via API
- [ ] Can list protocols via API
- [ ] Can get single protocol via API
- [ ] Can delete protocol via API
- [ ] TypeScript compilation passes
- [ ] Linting passes
- [ ] Code formatting passes

If all ✅, you're ready for Week 3!

---

## What's Next

### Week 3 (Protocol Generator Pipeline)
- Implement domain classifier
- Implement prompt builder
- Integrate LiteLLM for LLM calls
- Add validation logic
- Generate notebooks

### Coming Soon
- Frontend chat interface
- Sandbox execution
- Tellurium integration
- Full end-to-end flow

---

## Quick Reference: API Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/health` | Health check |
| GET | `/api/protocols?user_id=1` | List protocols |
| POST | `/api/protocols` | Create protocol |
| GET | `/api/protocols/:id` | Get protocol |
| PUT | `/api/protocols/:id` | Update (stub) |
| DELETE | `/api/protocols/:id` | Delete protocol |
| GET | `/api/skills` | List skills |
| GET | `/api/skills?domain=pcr` | Filter skills |
| POST | `/api/skills` | Create skill |

---

*Last Updated: 2026-06-20*
*Week 2 Setup Complete*
