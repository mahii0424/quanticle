# Week 1: Foundation & Development Environment - Complete Setup Guide

This guide walks you through setting up a complete, working development environment from scratch.

## Prerequisites

- Node.js 18+ ([download](https://nodejs.org))
- npm 9+ (comes with Node.js)
- Docker & Docker Compose ([download](https://www.docker.com/products/docker-desktop))
- Git
- A PostgreSQL client (psql) - optional but recommended

## Step 1: Clone & Initialize Project

```bash
# Navigate to the project
cd /Users/smyan/Desktop/Coding/Quanticle/quanticle-mvp

# Make setup scripts executable
chmod +x scripts/setup-dev.sh
chmod +x scripts/verify-env.sh
```

## Step 2: Run Initial Setup

```bash
# Run the setup script
./scripts/setup-dev.sh
```

This will:
- Check Node.js and npm versions
- Install all dependencies
- Create `.env.local` from template
- Guide you through next steps

## Step 3: Configure Environment

### 3.1 Edit `apps/web/.env.local`

The script created this from `.env.example`. For local development, it should look like:

```bash
# Database (local PostgreSQL via Docker)
DATABASE_URL=postgresql://quanticle:quanticle_dev_password@localhost:5432/quanticle_mvp

# LLM (local Ollama)
LITELLM_BASE_URL=http://localhost:11434/v1
LITELLM_MODEL=qwen2.5-coder:7b

# App
NODE_ENV=development
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3.2 Create `.env.local` for Supabase (optional for now)

If you want to use Supabase auth, add to `apps/web/.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

## Step 4: Start Docker Services

### 4.1 Start PostgreSQL & Ollama

```bash
# Start services in background
docker-compose up -d postgres ollama

# Verify they're running
docker-compose ps
```

Expected output:
```
NAME                 COMMAND                  STATE
quanticle-postgres   "docker-entrypoint.s…"  Up (healthy)
quanticle-ollama     "ollama serve"           Up
```

### 4.2 Verify Database Connection

```bash
# Test the connection
psql postgresql://quanticle:quanticle_dev_password@localhost:5432/quanticle_mvp -c "SELECT now();"
```

Expected output:
```
              now
-------------------------------
 2026-06-20 12:00:00.123456+00
```

### 4.3 Pull Ollama Model

This is REQUIRED before running the application:

```bash
# Pull the model (first time: ~5-10 mins, ~5GB download)
docker exec quanticle-ollama ollama pull qwen2.5-coder:7b

# Verify model is pulled
docker exec quanticle-ollama ollama list
```

Expected output:
```
NAME                    ID              SIZE      MODIFIED
qwen2.5-coder:7b       abc123def...    5.2 GB    2 hours ago
```

## Step 5: Setup & Run Database Migrations

### 5.1 Generate migrations

```bash
cd apps/web
npm run db:generate
```

This creates migration files in `apps/web/drizzle/` based on your schema.

### 5.2 Apply migrations

```bash
npm run db:push
```

Expected output:
```
✅ Applying migrations...
✅ 0_init.sql
✅ Tables created: users, protocols, protocol_versions, skills, domain_templates
✅ Indexes created: 10 total
✅ Foreign keys verified
```

### 5.3 Verify database structure

```bash
# Open Drizzle Studio to inspect database
npm run db:studio

# Opens browser at: http://localhost:5555
```

In Drizzle Studio, you should see:
- users table (empty)
- protocols table (empty)
- protocol_versions table (empty)
- skills table (empty)
- domain_templates table (empty)

## Step 6: Verify Environment

```bash
cd /Users/smyan/Desktop/Coding/Quanticle/quanticle-mvp
./scripts/verify-env.sh
```

Expected output:
```
✓ Node.js: ...
✓ npm: ...
✓ Docker: ...
✓ PostgreSQL client: ...
✓ .env.local: Found
✓ docker-compose.yml: Found
✓ PostgreSQL: Running on localhost:5432
✓ Ollama: Running on localhost:11434
✓ Web app: Found
✓ Protocol generator: Found
✓ Types package: Found
✓ Schemas package: Found

Summary: 12 passed, 0 failed
✓ All checks passed! Ready to develop.
```

## Step 7: Start Development Server

```bash
# From root directory
npm run dev

# OR start individual services:
cd apps/web && npm run dev        # Next.js on :3000
# In another terminal:
cd services/protocol-generator && npm run dev
```

Expected output:
```
> @quanticle/web@0.1.0 dev
> next dev

  ▲ Next.js 14.0.0
  - Local:        http://localhost:3000
  - Modules:      2.3 MB
```

## Step 8: Test the Setup

### 8.1 Test Web App

Open http://localhost:3000 in your browser. You should see the app loading.

### 8.2 Test Health Endpoint

```bash
curl http://localhost:3000/api/health
```

Expected response:
```json
{
  "success": true,
  "status": "healthy",
  "database": "connected",
  "timestamp": "2026-06-20T..."
}
```

### 8.3 Test API Endpoints

```bash
# List protocols (empty)
curl "http://localhost:3000/api/protocols?user_id=1"

# Expected: {"success": true, "data": []}

# List skills (empty)
curl "http://localhost:3000/api/skills"

# Expected: {"success": true, "data": []}
```

### 8.4 Test LLM Connection

```bash
curl http://localhost:11434/api/tags
```

Expected response shows your models:
```json
{
  "models": [
    {
      "name": "qwen2.5-coder:7b",
      "digest": "...",
      "size": 5368709120,
      "details": {...}
    }
  ]
}
```

## Step 9: Seed Test Data (Optional)

To add test users and protocols:

```bash
# Create test user manually via Drizzle Studio:
# 1. Open http://localhost:5555
# 2. Go to "users" table
# 3. Click "Add row"
# 4. Fill in: email=test@example.com, name=Test User
# 5. Save

# Then test creating a protocol:
curl -X POST http://localhost:3000/api/protocols \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": 1,
    "domain": "pcr",
    "title": "Test Protocol",
    "user_prompt": "Generate a PCR protocol"
  }'
```

## Troubleshooting

### Docker won't start

```bash
# Check Docker is running
docker ps

# If error "Cannot connect to Docker daemon", start Docker Desktop
```

### Database connection refused

```bash
# Check PostgreSQL is running
docker-compose ps postgres

# If not running:
docker-compose up -d postgres

# Check logs:
docker-compose logs postgres
```

### Model not found in Ollama

```bash
# Pull the model
docker exec quanticle-ollama ollama pull qwen2.5-coder:7b

# Or any other model you prefer:
docker exec quanticle-ollama ollama pull llama2:7b
```

### Port already in use

```bash
# Check what's using the port
lsof -i :5432    # PostgreSQL
lsof -i :11434   # Ollama
lsof -i :3000    # Next.js
lsof -i :5555    # Drizzle Studio

# Kill the process
kill -9 <PID>

# Or change docker-compose ports for local services
```

### TypeScript errors

```bash
# Regenerate types
npm run type-check

# Or from root:
tsc --noEmit
```

### npm install fails

```bash
# Clear npm cache
npm cache clean --force

# Delete node_modules and reinstall
rm -rf node_modules package-lock.json
npm install
```

## Common Commands Reference

```bash
# Development
npm run dev              # Start all services
npm run type-check      # Check TypeScript
npm run lint           # Lint code
npm run format         # Format code

# Database
npm run db:push        # Apply migrations
npm run db:generate    # Generate migrations
npm run db:studio      # Open Drizzle Studio

# Docker
docker-compose up -d              # Start services
docker-compose down               # Stop services
docker-compose logs postgres      # View logs
docker exec quanticle-ollama ollama list  # List models
```

## What Should Be Working Now

✅ Node.js and npm installed
✅ Docker containers running (PostgreSQL, Ollama)
✅ Database schema created
✅ Development server running
✅ API endpoints responding
✅ LLM connection verified
✅ Type checking passing
✅ All services can communicate

## Next Steps

Once all the above is working:

1. **Week 2**: Build and test API endpoints thoroughly
2. **Week 3**: Integrate protocol generation pipeline
3. **Week 4+**: Frontend components and full end-to-end testing

---

*If you encounter issues not listed here, check the Docker logs:*

```bash
# See all service logs
docker-compose logs

# Follow logs in real-time
docker-compose logs -f

# Logs for specific service
docker-compose logs postgres
docker-compose logs ollama
```
