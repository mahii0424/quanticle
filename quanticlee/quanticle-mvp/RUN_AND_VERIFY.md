# Run and Verify - Complete Implementation

## Quick Start (10 minutes)

### Prerequisites
```bash
# Ensure you have:
- Node.js 18+
- PostgreSQL running (or docker-compose)
- Ollama with model (for LLM)
```

### Step 1: Start Services
```bash
# Terminal 1: Start PostgreSQL and Ollama
docker-compose up -d postgres ollama

# Wait for services to be healthy
docker-compose ps
# Both should show "Up"

# Pull the LLM model
docker exec quanticle-ollama ollama pull qwen2.5-coder:7b
```

### Step 2: Initialize Database
```bash
# Terminal 2: Setup database
cd apps/web
npm install  # If needed
npm run db:push  # Create tables
```

### Step 3: Seed Database
```bash
# From apps/web:
npm run db:seed  # Populate domain templates and example data

# Verify in Drizzle Studio:
npm run db:studio  # Opens http://localhost:5555
# Should see all 5 domain templates with complete data
```

### Step 4: Start Development Server
```bash
# Terminal 3: Start Next.js dev server
npm run dev
# App available at http://localhost:3000
```

---

## Verification Checklist

### ✅ Database
```bash
# Check tables exist
psql $DATABASE_URL -c "\dt"
# Should list: users, protocols, protocol_versions, skills, domain_templates

# Check domain templates
psql $DATABASE_URL -c "SELECT domain, LENGTH(systemPrompt) as prompt_length FROM domain_templates"
# Should show 5 domains with prompts > 2000 chars

# Check example user
psql $DATABASE_URL -c "SELECT * FROM users WHERE email = 'test@example.com'"
# Should find test user
```

### ✅ API - Health Check
```bash
curl http://localhost:3000/api/health

# Expected:
# {
#   "success": true,
#   "status": "healthy",
#   "database": "connected",
#   "timestamp": "2026-06-20T..."
# }
```

### ✅ API - Create Protocol
```bash
curl -X POST http://localhost:3000/api/protocols \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": 1,
    "domain": "pcr",
    "title": "Test PCR",
    "user_prompt": "Generate PCR protocol for 500bp"
  }'

# Expected: { "success": true, "data": { "id": 1, ... } }
```

### ✅ API - List Protocols
```bash
curl "http://localhost:3000/api/protocols?user_id=1"

# Expected: { "success": true, "data": [...] }
```

### ✅ API - Get Skills
```bash
curl http://localhost:3000/api/skills

# Expected: { "success": true, "data": [{ "domain": "pcr", ... }, ...] }

curl "http://localhost:3000/api/skills?domain=pcr"

# Expected: { "success": true, "data": [skills for PCR] }
```

### ✅ Frontend - Dashboard
```
Open http://localhost:3000/dashboard in browser

Should see:
- Protocol statistics cards (Total, Completed, Drafts, Execution Time)
- Protocol list table
- Quick start buttons
- Domain reference list
- No errors in browser console
```

### ✅ Frontend - Create Protocol
```
Click "+ New Protocol"

Should see:
- Domain dropdown (5 domains)
- Title input
- Detailed prompt textarea
- Domain descriptions
- Character counter
- Submit and Clear buttons
- No errors
```

### ✅ Frontend - Protocol List
```
On dashboard:
- Table displays all protocols
- Can filter by domain
- Can see pagination
- Can delete protocols
- Links to protocol detail pages
```

---

## Run Tests

### Integration Tests
```bash
# Requires dev server running
npm run test

# Expected output:
# ✓ Quanticle Protocol Generation - End-to-End Tests
#   ✓ API Health
#   ✓ Protocol CRUD Operations
#   ✓ Protocol Generation Pipeline
#   ✓ Skills API
#   ✓ Error Handling
#   ✓ Performance
#   ✓ Data Validation
#   ✓ API Response Format
# ✓ Performance Benchmarks
```

### Type Checking
```bash
npm run type-check

# Expected: No errors found
```

### Linting
```bash
npm run lint

# Expected: No errors
```

---

## Code Organization Verification

### Check Component Structure
```bash
# Should exist and be functional
ls -la apps/web/app/components/
# Should contain: ProtocolForm.tsx, ProtocolList.tsx

# Should exist and contain React code
cat apps/web/app/components/ProtocolForm.tsx | head -50
# Should show: 'use client', useState, useForm, zodResolver
```

### Check API Routes Structure
```bash
# Should exist and be functional
ls -la apps/web/app/api/protocols/
# Should contain: route.ts, [id]/route.ts, [id]/execute/route.ts

# Should show real handlers
cat apps/web/app/api/protocols/route.ts | grep "export async function"
# Should show: GET and POST
```

### Check Database Setup
```bash
# Should have complete schema
cat apps/web/lib/database/schema.ts | grep "export const" | wc -l
# Should show: 5+ tables defined

# Should have seed data
cat apps/web/lib/database/seed.ts | grep -c "domain:"
# Should show: 5 (one per domain)
```

### Check Configuration
```bash
# Should have utility functions
cat apps/web/lib/config.ts | grep "export function" | wc -l
# Should show: 10+ utility functions

# Should have domains defined
cat apps/web/lib/config.ts | grep -c "DOMAINS"
# Should show domain configuration
```

### Check Workflows
```bash
# Should have complete workflow implementation
cat apps/web/lib/workflows/protocol-workflow.ts | grep "async " | wc -l
# Should show: 5+ async methods

# Should have workflow examples
cat apps/web/lib/workflows/protocol-workflow.ts | grep "EXAMPLES"
# Should show workflow usage examples
```

---

## Manual Testing Scenarios

### Scenario 1: Generate Protocol
```
1. Go to http://localhost:3000/dashboard
2. Click "+ New Protocol"
3. Select domain: PCR
4. Enter title: "My PCR Protocol"
5. Enter prompt: "Generate PCR protocol for 500bp amplicon"
6. Click "Generate Protocol"
7. Should see: success message + protocol details

Expected result:
- Protocol created in database
- Status changes from draft to complete
- Results shown on page
```

### Scenario 2: List and Filter
```
1. On dashboard, see protocol list
2. Click filter dropdown
3. Select "PCR" domain
4. List should filter to only PCR protocols
5. Click "All Domains" to reset

Expected result:
- Filtering works correctly
- Count updates
- UI remains responsive
```

### Scenario 3: Execute Protocol
```
1. Click on protocol in list
2. Should show protocol details
3. Click "Execute"
4. Should show execution progress
5. After completion, show results

Expected result:
- Execution completes (status 'complete')
- Results stored in database
- UI shows execution output
```

---

## Performance Verification

### API Response Times
```bash
# Health check (should be <1s)
time curl http://localhost:3000/api/health

# Protocol list (should be <3s)
time curl "http://localhost:3000/api/protocols?user_id=1&limit=20"

# Skills list (should be <3s)
time curl http://localhost:3000/api/skills
```

### Database Query Performance
```bash
# Check indices are being used
psql $DATABASE_URL -c "\timing on"
psql $DATABASE_URL -c "SELECT * FROM protocols WHERE user_id = 1 LIMIT 10;"
# Should complete in <100ms with index

psql $DATABASE_URL -c "SELECT * FROM skills WHERE domain = 'pcr';"
# Should complete in <50ms with index
```

---

## TypeScript & Build Verification

### Type Checking
```bash
npm run type-check
# Must pass with no errors
```

### Build for Production
```bash
npm run build

# Should complete without errors
ls -la .next/
# Should have build artifacts
```

### Next.js Verification
```bash
npm run start

# Should start production server on port 3000
# Visit http://localhost:3000/dashboard
# Should render without errors
```

---

## Code Quality Metrics

### Codebase Size
```bash
find apps/web apps/web -name "*.tsx" -o -name "*.ts" | grep -E "(components|lib|api)" | xargs wc -l

# Expected:
# ~2500+ lines in these directories
```

### Test Coverage
```bash
npm run test -- --coverage

# Expected:
# Statements: >60%
# Branches: >50%
# Functions: >60%
# Lines: >60%
```

### Dependency Health
```bash
npm list

# Should show all packages installed
# No major version conflicts
```

---

## Browser DevTools Verification

### Network Tab
```
1. Open http://localhost:3000/dashboard
2. Open DevTools (F12)
3. Go to Network tab
4. Reload page
5. Check requests:

Expected:
- api/health: 200, <1s
- api/protocols: 200, <3s
- api/skills: 200, <3s
- No 404s or 500s
- Bundle sizes reasonable (<500KB JS)
```

### Console Tab
```
1. Open http://localhost:3000/dashboard
2. Go to Console tab
3. Reload page

Expected:
- No JavaScript errors
- No 404 warnings
- Successful API calls logged (if logging enabled)
```

### React DevTools
```
1. Install React DevTools extension
2. Inspect components

Expected:
- ProtocolList component present
- ProtocolForm component present
- State management working
- Props flowing correctly
```

---

## Complete Verification Command

Run this to verify everything works:

```bash
#!/bin/bash
echo "🧪 Running complete verification..."

echo "1. Health check..."
curl -f http://localhost:3000/api/health > /dev/null && echo "✓ API healthy" || echo "✗ API unhealthy"

echo "2. Database..."
psql $DATABASE_URL -c "SELECT COUNT(*) FROM domain_templates" > /dev/null && echo "✓ Database ready" || echo "✗ Database failed"

echo "3. Types..."
npm run type-check > /dev/null 2>&1 && echo "✓ TypeScript ok" || echo "✗ TypeScript errors"

echo "4. Build..."
npm run build > /dev/null 2>&1 && echo "✓ Build ok" || echo "✗ Build failed"

echo "5. Tests..."
npm run test > /dev/null 2>&1 && echo "✓ Tests passing" || echo "✗ Tests failing"

echo "✅ Verification complete!"
```

---

## Troubleshooting

### API returns 404
```
Check:
1. Dev server running: npm run dev
2. Correct port: http://localhost:3000
3. Endpoint exists: /api/health should work
```

### Database connection failed
```
Check:
1. PostgreSQL running: docker-compose ps
2. DATABASE_URL set: echo $DATABASE_URL
3. Migrations run: npm run db:push
```

### Component not rendering
```
Check:
1. Browser console for errors
2. DevTools React tab
3. No TypeScript errors: npm run type-check
4. Rebuild: npm run build
```

### Tests failing
```
Check:
1. Dev server running (required for integration tests)
2. Database seeded
3. All services healthy
4. Run single test: npm run test -- protocol.test.ts
```

---

## Success Criteria

All the following should be TRUE:
- ✅ `curl http://localhost:3000/api/health` returns 200
- ✅ `npm run type-check` passes with no errors
- ✅ Dashboard loads without console errors
- ✅ Can create protocol via form
- ✅ Can list protocols
- ✅ Can filter by domain
- ✅ All database tables exist with data
- ✅ Integration tests pass (or run successfully)
- ✅ Build completes without errors
- ✅ Frontend components render properly

**If all above are TRUE: Implementation is complete and working** ✅

---

*Verification Guide Generated: 2026-06-20*
*Complete working implementation ready for testing*
