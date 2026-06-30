# Quanticle Quick Start Checklist

Use this checklist to verify your Week 1 setup is complete.

## Phase 1: Prerequisites (15 mins)

- [ ] **Node.js v18+**
  ```bash
  node --version  # Should show v18+
  ```

- [ ] **npm v9+**
  ```bash
  npm --version   # Should show v9+
  ```

- [ ] **Git**
  ```bash
  git --version
  ```

## Phase 2: Clone & Install (30 mins)

- [ ] **Clone repository**
  ```bash
  cd ~/Desktop/Coding/Quanticle
  git clone <repo-url> quanticle-mvp
  cd quanticle-mvp
  ```

- [ ] **Install dependencies**
  ```bash
  npm install
  ```
  
  Expected output: Shows workspace dependencies, no errors

## Phase 3: External Services (45 mins)

### PostgreSQL Database (Neon)

- [ ] Create account at https://neon.tech
- [ ] Create new project
- [ ] Copy connection string
- [ ] Connection string format:
  ```
  postgresql://user:password@ep-xxxxx.us-east-1.neon.tech/neondb?sslmode=require
  ```

### Supabase Authentication

- [ ] Create account at https://supabase.com
- [ ] Create new project
- [ ] Go to Settings → API Keys
- [ ] Copy:
  - [ ] `NEXT_PUBLIC_SUPABASE_URL`
  - [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - [ ] `SUPABASE_SERVICE_ROLE_KEY`

### Ollama Local LLM

- [ ] Install from https://ollama.ai
- [ ] Start Ollama:
  ```bash
  ollama serve
  ```
  Keep this running in background

- [ ] Pull model (in new terminal):
  ```bash
  ollama pull qwen2.5-coder:7b
  ```

- [ ] Verify Ollama:
  ```bash
  curl http://localhost:11434/api/tags
  ```
  Should show models list

## Phase 4: Environment Setup (10 mins)

- [ ] **Create .env.local**
  ```bash
  cp .env.example .env.local
  ```

- [ ] **Edit .env.local** with:
  ```
  DATABASE_URL=postgresql://user:pass@host/db?sslmode=require
  NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
  NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
  SUPABASE_SERVICE_ROLE_KEY=eyJ...
  LITELLM_MODEL=local/ollama-qwen2.5-coder:7b
  LITELLM_BASE_URL=http://localhost:11434/v1
  NODE_ENV=development
  NEXT_PUBLIC_APP_URL=http://localhost:3000
  ```

- [ ] **Verify .env.local exists**
  ```bash
  cat .env.local | head -5
  ```

## Phase 5: Database Setup (5 mins)

- [ ] **Run migrations**
  ```bash
  npm run db:push
  ```
  
  Expected: Tables created successfully

- [ ] **Explore database (optional)**
  ```bash
  npm run db:studio
  ```
  Visit http://localhost:5555

## Phase 6: Start Development Servers (5 mins)

### Terminal 1: Frontend
```bash
cd apps/web
npm run dev
```
Expected: `http://localhost:3000`

### Terminal 2: Protocol Generator (optional for Week 1)
```bash
cd services/protocol-generator
npm run dev
```

### Terminal 3: Ollama (if not already running)
```bash
ollama serve
```

## Phase 7: Verification (10 mins)

- [ ] **Frontend loads**
  Visit http://localhost:3000
  Should see Quanticle homepage

- [ ] **Database works**
  ```bash
  npm run db:studio
  ```
  Can see tables: users, protocols, skills

- [ ] **Ollama responds**
  ```bash
  curl http://localhost:11434/api/tags
  ```
  Shows `qwen2.5-coder:7b` in list

- [ ] **TypeScript compiles**
  ```bash
  npm run type-check
  ```
  No errors

## Phase 8: First Test (5 mins)

- [ ] **Run tests**
  ```bash
  npm test
  ```
  (Will be empty at Week 1 - just verify command works)

- [ ] **Code quality**
  ```bash
  npm run lint    # Should pass
  npm run format  # Should format code
  ```

## ✅ All Set!

If you've completed all checks, you're ready for Week 2!

**Next**: Read Week 2 section in `IMPLEMENTATION_ROADMAP.md`

---

## Troubleshooting Quick Links

| Issue | Solution |
|-------|----------|
| Port 3000 in use | `lsof -i :3000` then `kill -9 <PID>` |
| npm install fails | `npm cache clean --force` then retry |
| Database connection error | Check DATABASE_URL in .env.local |
| Ollama not found | `ollama pull qwen2.5-coder:7b` |
| TypeScript errors | `npm run type-check` to see details |

---

## Time Estimates

- Prerequisites: ~15 mins
- Clone & Install: ~30 mins (most time is npm install)
- External Services: ~45 mins
- Environment: ~10 mins
- Database: ~5 mins
- Dev Servers: ~5 mins
- Verification: ~10 mins

**Total**: ~2 hours for first-time setup

---

**Status**: Week 1 Complete
**Next Step**: Week 2 Database & API Implementation
**Questions**: See SETUP.md → Troubleshooting
