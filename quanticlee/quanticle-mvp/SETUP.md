# Quanticle Development Setup Guide

Complete step-by-step guide to set up Quanticle MVP for local development.

## Prerequisites

Ensure you have installed:
- **Node.js**: v18+ ([download](https://nodejs.org/))
- **npm**: v9+ (comes with Node.js)
- **Git**: For version control
- **PostgreSQL client** (optional but helpful): For debugging database issues

Verify installation:
```bash
node --version    # Should be v18+
npm --version     # Should be v9+
git --version
```

## Part 1: Clone Repository & Install Dependencies

### 1.1 Clone the Repository

```bash
cd ~/Desktop/Coding/Quanticle
git clone <repo-url> quanticle-mvp
cd quanticle-mvp
```

### 1.2 Install Dependencies

```bash
# Install all workspace dependencies
npm install

# Verify installation
npm list --depth=0
```

This installs:
- `apps/web` - Next.js frontend
- `services/protocol-generator` - Core AI pipeline
- `packages/types` - Shared types
- `packages/schemas` - Shared validation schemas

**Expected output**: You should see workspaces listed without errors.

## Part 2: External Services Setup

### 2.1 PostgreSQL Database (Neon)

Quanticle uses Neon for serverless PostgreSQL.

**Steps**:
1. Create account at https://neon.tech (free tier available)
2. Create new project
3. Go to "Connection string" section
4. Copy connection string that looks like:
   ```
   postgresql://user:password@ep-random.us-east-1.neon.tech/database?sslmode=require
   ```
5. Save this for next step

**Verify connection**:
```bash
# Install psql if needed (macOS with Homebrew)
brew install postgresql

# Test connection (replace URL with your DATABASE_URL)
psql postgresql://user:password@host/database?sslmode=require -c "SELECT 1"
# Should return: 1
```

### 2.2 Supabase Authentication

Quanticle uses Supabase for user authentication.

**Steps**:
1. Create account at https://supabase.com (free tier available)
2. Create new project
3. Go to Settings → API Keys
4. Copy:
   - `URL` (e.g., `https://your-project.supabase.co`)
   - `anon public` key (under `Project API keys`)
   - `service_role` key (under `Project API keys`)

**Verify connection**:
```bash
# You can test this after .env.local setup (next step)
curl https://your-project.supabase.co/auth/v1/health
# Should return: {"status":"ok"}
```

### 2.3 Ollama (Local LLM)

Quanticle MVP uses Ollama for local LLM inference.

**Steps**:

1. **Install Ollama**:
   - macOS: https://ollama.ai/download/mac
   - Linux: https://ollama.ai/download/linux
   - Windows: https://ollama.ai/download/windows

2. **Start Ollama**:
   ```bash
   ollama serve
   ```
   (Keep this terminal open)

3. **In a new terminal, pull the model**:
   ```bash
   ollama pull qwen2.5-coder:7b
   ```
   This downloads ~5GB model (~10 minutes on fast connection)

4. **Verify Ollama is running**:
   ```bash
   curl http://localhost:11434/api/tags
   ```
   Should return JSON with list of models including `qwen2.5-coder:7b`

**Note**: Keep Ollama running while developing. Model loads automatically after first use.

## Part 3: Environment Configuration

### 3.1 Create .env.local

```bash
# From quanticle-mvp directory
cp .env.example .env.local
```

### 3.2 Edit .env.local

Open `.env.local` in your editor and fill in the values:

```bash
# Database (from Neon)
DATABASE_URL=postgresql://your_user:your_password@ep-xxxxx.us-east-1.neon.tech/neondb?sslmode=require

# Supabase (from Supabase project settings)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# LiteLLM (points to local Ollama)
LITELLM_MODEL=local/ollama-qwen2.5-coder:7b
LITELLM_BASE_URL=http://localhost:11434/v1

# App settings
NODE_ENV=development
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Logging
LOG_LEVEL=info
```

**Important**: 
- Keep `.env.local` secret (it's in .gitignore)
- Never commit `.env.local` to git
- Use `.env.example` as template for team members

### 3.3 Verify Environment

```bash
# Check file exists and isn't empty
cat .env.local

# Verify database connection
DATABASE_URL=$(grep DATABASE_URL .env.local | cut -d '=' -f2)
psql $DATABASE_URL -c "SELECT NOW()"
# Should show current timestamp

# Verify Ollama is running
curl http://localhost:11434/api/tags
```

## Part 4: Database Setup

### 4.1 Run Migrations

```bash
# From quanticle-mvp directory
npm run db:push
```

This:
1. Creates all tables (users, protocols, skills, etc.)
2. Sets up indexes and constraints
3. Initializes with default data

**Expected output**:
```
✅ Applying migrations...
✅ Tables created successfully
```

### 4.2 Seed Domain Templates (Optional)

```bash
# Coming in Week 2 - database will have empty templates
# This populates PCR, enzyme kinetics, etc. configurations
```

### 4.3 Explore Database (Optional)

```bash
# Open Drizzle Studio web UI
npm run db:studio
```

Visit http://localhost:5555 to explore tables, run queries, view data.

## Part 5: Start Development Servers

### 5.1 Terminal 1: Frontend Server

```bash
cd apps/web
npm run dev
```

Expected output:
```
> next dev

  ▲ Next.js 14.0.0
  - Local:        http://localhost:3000
```

### 5.2 Terminal 2: Protocol Generator (Watch Mode)

```bash
cd services/protocol-generator
npm run dev
```

Expected output:
```
> tsx --watch src/index.ts

Watching for changes...
```

### 5.3 Terminal 3: Ollama (if not already running)

```bash
ollama serve
```

## Part 6: Verify Everything Works

### 6.1 Open Application

Visit http://localhost:3000 in your browser.

You should see:
- Quanticle homepage
- Chat interface (once built)
- Login/signup buttons

### 6.2 Test Authentication

1. Click "Sign Up"
2. Enter email and password
3. Verify email (if required by Supabase)
4. Should redirect to dashboard

### 6.3 Test Database Connection

In browser console (F12):
```javascript
// If frontend can reach backend
fetch('/api/protocols')
  .then(r => r.json())
  .then(console.log)
```

Should return empty array `[]` (no protocols yet).

### 6.4 Test Ollama Connection

```bash
# From terminal
curl -X POST http://localhost:11434/api/generate \
  -H "Content-Type: application/json" \
  -d '{"model":"qwen2.5-coder:7b","prompt":"Hello","stream":false}' \
  | jq '.response'
```

Should see model response (takes ~5 seconds).

## Part 7: Code Quality Setup

### 7.1 Install Pre-commit Hook (Optional)

```bash
# Auto-format code before committing
npm install husky lint-staged --save-dev
npx husky install

# Create hook file
cat > .husky/pre-commit << 'EOF'
#!/bin/sh
npm run lint
npm run type-check
EOF

chmod +x .husky/pre-commit
```

### 7.2 Format & Lint Code

```bash
# Format all code
npm run format

# Lint for errors
npm run lint

# Type check
npm run type-check
```

## Part 8: First Development Task

Now you're ready to start Week 1 tasks!

### Task: Create a Simple API Endpoint

1. **Create endpoint file**:
   ```bash
   mkdir -p apps/web/app/api/health
   touch apps/web/app/api/health/route.ts
   ```

2. **Add endpoint code** (see Week 1 Task below)

3. **Test it**:
   ```bash
   curl http://localhost:3000/api/health
   ```

## Troubleshooting

### Port Already in Use

If you see "Port 3000 already in use":
```bash
# Find process using port 3000
lsof -i :3000

# Kill it
kill -9 <PID>

# Or use different port
npm run dev -- -p 3001
```

### Database Connection Fails

```bash
# Verify DATABASE_URL is set
echo $DATABASE_URL

# Test connection manually
psql $DATABASE_URL -c "SELECT 1"

# If connection timeout, check:
# 1. Neon project is active
# 2. Your IP is whitelisted (usually automatic)
# 3. Network isn't blocking port 5432
```

### Ollama Model Not Found

```bash
# Check what models are available
ollama list

# If qwen2.5-coder:7b not listed, pull it
ollama pull qwen2.5-coder:7b

# Verify it's available
ollama list | grep qwen
```

### npm install Fails

```bash
# Clear cache
npm cache clean --force

# Delete lockfile and reinstall
rm package-lock.json
npm install
```

### TypeScript Errors

```bash
# Clear build cache
rm -rf .next dist
npm run type-check
```

## Next Steps

1. ✅ You've completed setup
2. 📖 Read ARCHITECTURE.md to understand the codebase
3. 🚀 Start Week 1 tasks (in IMPLEMENTATION_ROADMAP.md)
4. 💬 Join Discord/Slack for team communication

## Getting Help

1. Check this file for common issues
2. Read ARCHITECTURE.md for design questions
3. Check error logs in terminal
4. Create GitHub issue with:
   - Steps to reproduce
   - Error message
   - Environment (Node version, OS, etc.)

---

**Last Updated**: 2026-06-20
**Status**: Ready for development ✅
