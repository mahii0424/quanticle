# Week 1: Foundation & Development Environment - Implementation Guide

## Overview

Week 1 focuses on building a SOLID, TESTED foundation. Every file must actually work, not be scaffolding.

## What Gets Built This Week

```
Week 1 Deliverables:
├── Development Environment
│   ├── docker-compose.yml (PostgreSQL + Ollama)
│   ├── .env configuration
│   ├── Setup scripts
│   └── Verification scripts
├── Monorepo Structure
│   ├── Root tsconfig.json
│   ├── Root package.json with working scripts
│   ├── apps/web (Next.js)
│   ├── services/protocol-generator (Node.js service)
│   ├── packages/types (Shared types)
│   └── packages/schemas (Validation schemas)
├── Database Foundation
│   ├── Database schema (5 tables)
│   ├── Drizzle ORM configuration
│   ├── Connection pooling
│   └── Initial migrations
└── API Foundation
    ├── Health check endpoint
    ├── Error handling utilities
    └── Response formatting
```

## Implementation Checklist

### Phase 1: Setup (MUST COMPLETE FIRST)

#### 1.1 Docker & Services
- [ ] `docker-compose.yml` created and tested
- [ ] PostgreSQL starts and stays healthy
- [ ] Ollama starts and can serve models
- [ ] Both services connect properly

Run:
```bash
docker-compose up -d postgres ollama
docker-compose ps  # Should show both as "Up"
docker exec quanticle-postgres psql -U quanticle -d quanticle_mvp -c "SELECT 1"
docker exec quanticle-ollama ollama list
```

#### 1.2 Environment Configuration
- [ ] `.env.example` has all variables documented
- [ ] `apps/web/.env.local` created from template
- [ ] All required variables filled in
- [ ] Verified with `scripts/verify-env.sh`

Run:
```bash
cp .env.example apps/web/.env.local
# Edit apps/web/.env.local with local values
./scripts/verify-env.sh  # Should pass all checks
```

#### 1.3 NPM Monorepo Setup
- [ ] Root `package.json` has correct workspaces
- [ ] Root scripts work (`npm run build`, `npm run test`)
- [ ] All packages can be imported from each other
- [ ] TypeScript compilation passes

Run:
```bash
npm install
npm run type-check  # Should have NO errors
npm run build --workspaces
```

### Phase 2: TypeScript Configuration (MUST COMPLETE SECOND)

#### 2.1 Root TypeScript Config
- [ ] `tsconfig.json` at root configured for monorepo
- [ ] Path aliases set up (@quanticle/*, etc.)
- [ ] Strict mode enabled
- [ ] Module resolution correct

#### 2.2 Web App TypeScript Config
- [ ] `apps/web/tsconfig.json` extends root config
- [ ] Next.js specific settings included
- [ ] Path aliases configured
- [ ] Compilation without errors

#### 2.3 Service TypeScript Config
- [ ] `services/protocol-generator/tsconfig.json` configured
- [ ] CommonJS output for Node.js
- [ ] Module resolution correct

Verify:
```bash
npm run type-check
# Should output: "No errors found"
```

### Phase 3: Database Setup (MUST COMPLETE THIRD)

#### 3.1 Database Connection
- [ ] `.env` has valid `DATABASE_URL`
- [ ] Connection can be made to PostgreSQL
- [ ] Connection pooling configured
- [ ] Health check script works

Test:
```bash
psql $DATABASE_URL -c "SELECT 1"
# Should return: 1
```

#### 3.2 Drizzle Schema
- [ ] `apps/web/lib/database/schema.ts` complete and valid
- [ ] All 5 tables defined (users, protocols, protocol_versions, skills, domain_templates)
- [ ] Indexes defined
- [ ] Foreign keys defined
- [ ] TypeScript types auto-generated

Verify:
```bash
cd apps/web
npm run db:generate
# Should create files in apps/web/drizzle/
```

#### 3.3 Database Initialization
- [ ] `drizzle.config.ts` correctly configured
- [ ] Migrations can be generated
- [ ] Migrations can be applied
- [ ] Schema exists in database

Run:
```bash
cd apps/web
npm run db:push
# Should apply migrations and create tables
```

#### 3.4 Database Verification
- [ ] All tables exist
- [ ] All indexes created
- [ ] Foreign keys working
- [ ] Sample data can be inserted

Verify:
```bash
psql $DATABASE_URL -c "\dt"  # List tables
# Should show: users, protocols, protocol_versions, skills, domain_templates
```

### Phase 4: API Foundation (MUST COMPLETE FOURTH)

#### 4.1 Response Utilities
- [ ] `apps/web/lib/api/response.ts` implemented
- [ ] `successResponse()` function works
- [ ] `errorResponse()` function works
- [ ] HTTP status constants defined

Test:
```typescript
import { successResponse, errorResponse, HTTP_STATUS } from '@/lib/api/response'

const success = successResponse({ id: 1, name: "test" })
// Should be: { success: true, data: { id: 1, name: "test" } }

const error = errorResponse("Something went wrong")
// Should be: { success: false, error: "Something went wrong" }
```

#### 4.2 Health Check Endpoint
- [ ] `apps/web/app/api/health/route.ts` implemented
- [ ] Can test database connection
- [ ] Returns proper status
- [ ] Error handling for failures

Test:
```bash
npm run dev
# In another terminal:
curl http://localhost:3000/api/health
# Should return: { success: true, status: "healthy", database: "connected", ... }
```

#### 4.3 Error Handling
- [ ] All endpoints have try/catch
- [ ] All errors return proper HTTP status codes
- [ ] All errors return proper JSON format
- [ ] No 500 errors for user input validation

Test:
```bash
curl -X POST http://localhost:3000/api/invalid-endpoint
# Should return 404 with proper error format
```

### Phase 5: Validation Schemas (MUST COMPLETE FIFTH)

#### 5.1 Zod Schemas
- [ ] `packages/schemas/src/protocol.ts` complete
- [ ] `packages/schemas/src/auth.ts` complete
- [ ] `packages/schemas/src/skill.ts` complete
- [ ] All schemas export TypeScript types

Test:
```bash
npm run build --workspace=@quanticle/schemas
# Should compile without errors
```

#### 5.2 Schema Usage
- [ ] Schemas can be imported in API routes
- [ ] Validation works for valid input
- [ ] Validation fails gracefully for invalid input
- [ ] Error messages are helpful

### Phase 6: Testing & Verification (MUST COMPLETE SIXTH)

#### 6.1 Automated Tests
- [ ] Create `scripts/test-api.sh` for manual API testing
- [ ] Create `scripts/test-db.sh` for database verification
- [ ] Create `scripts/test-llm.sh` for LLM connection
- [ ] All tests pass

#### 6.2 Manual Testing
- [ ] Test health endpoint: `curl http://localhost:3000/api/health`
- [ ] Test database connectivity
- [ ] Test LLM connection
- [ ] Test TypeScript compilation
- [ ] Test all npm scripts

#### 6.3 Documentation
- [ ] `WEEK_1_SETUP_GUIDE.md` (already done)
- [ ] `WEEK_1_IMPLEMENTATION.md` (this file)
- [ ] Developer README in root
- [ ] Troubleshooting guide

## Success Criteria for Week 1

✅ `npm run dev` starts all services
✅ All services communicate properly
✅ Database schema exists and is correct
✅ TypeScript compiles without errors
✅ All npm scripts work
✅ Health endpoint returns 200
✅ API error handling works
✅ Environment variables verified
✅ No scaffolding code (everything works)
✅ Documentation is complete

## Execution Timeline

1. **30 mins**: Setup & Docker
   - Run setup-dev.sh
   - Start docker-compose
   - Verify environment

2. **20 mins**: TypeScript
   - Configure tsconfig files
   - npm install
   - npm run type-check passes

3. **20 mins**: Database
   - Test connection
   - Run migrations
   - Verify schema

4. **15 mins**: API Foundation
   - Create response utilities
   - Create health endpoint
   - Test with curl

5. **10 mins**: Validation Schemas
   - Create Zod schemas
   - Test with imports

6. **10 mins**: Final Verification
   - Run all tests
   - Documentation complete
   - Everything working

**Total: ~105 minutes (1.75 hours)**

## Common Pitfalls to Avoid

❌ **DON'T**: Create files that don't actually work
✅ **DO**: Test every file as you create it

❌ **DON'T**: Skip database setup
✅ **DO**: Verify database connection before moving on

❌ **DON'T**: Have TypeScript errors
✅ **DO**: Run type-check and fix ALL errors

❌ **DON'T**: Assume npm workspaces work
✅ **DO**: Test importing between packages

❌ **DON'T**: Leave configuration for later
✅ **DO**: Get .env and docker-compose working first

❌ **DON'T**: Skip error handling
✅ **DO**: Handle errors in every API endpoint

## Testing Commands Reference

```bash
# Verify environment
./scripts/verify-env.sh

# Test database
psql $DATABASE_URL -c "SELECT version();"

# Test TypeScript
npm run type-check

# Test API
curl http://localhost:3000/api/health

# Test LLM
curl http://localhost:11434/api/tags

# Check Docker
docker-compose ps
docker-compose logs postgres

# List database tables
psql $DATABASE_URL -c "\dt"

# View database with Drizzle Studio
npm run db:studio
```

## Next Week Preview

Once Week 1 is 100% complete, Week 2 will:
- Implement complete CRUD API endpoints
- Add authentication middleware
- Create integration tests
- Seed database with test data
- Document all API endpoints

But ONLY after Week 1 is verified working!

---

*Week 1 is about building a FOUNDATION. Everything must work. Everything must be tested. No scaffolding.*
