# Quanticle MVP - Developer Guide

Welcome! This is the complete developer guide for the Quanticle MVP.

## Quick Start (5 minutes)

```bash
# 1. Setup environment
./scripts/setup-dev.sh

# 2. Start services
docker-compose up -d postgres ollama

# 3. Pull LLM model
docker exec quanticle-ollama ollama pull qwen2.5-coder:7b

# 4. Apply database migrations
npm run db:push

# 5. Start dev server
npm run dev

# 6. Open http://localhost:3000
```

## Project Structure

```
quanticle-mvp/
├── apps/
│   └── web/                    # Next.js 14 frontend + API routes
│       ├── app/
│       │   ├── api/           # API routes
│       │   ├── layout.tsx      # Root layout
│       │   └── page.tsx        # Home page
│       ├── lib/
│       │   ├── database/       # Drizzle ORM schema & client
│       │   ├── auth/           # Supabase auth client
│       │   └── api/            # Response utilities
│       └── public/             # Static assets
│
├── services/
│   └── protocol-generator/     # Node.js service (protocol generation pipeline)
│       ├── src/
│       │   ├── types.ts        # Type definitions
│       │   ├── stages/         # 6 stages of pipeline
│       │   ├── pipeline.ts     # Orchestrator
│       │   └── index.ts        # Exports
│       └── package.json
│
├── packages/
│   ├── types/                  # Shared TypeScript types
│   └── schemas/                # Zod validation schemas
│
├── scripts/
│   ├── setup-dev.sh           # Initial setup
│   ├── verify-env.sh          # Verify environment
│   ├── test-api.sh            # Test API endpoints
│   └── test-db.sh             # Test database
│
└── docker-compose.yml          # PostgreSQL + Ollama
```

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, React 19, TypeScript |
| Backend | Node.js, Express (in API routes) |
| Database | PostgreSQL, Drizzle ORM |
| Validation | Zod |
| Auth | Supabase (optional) |
| LLM | Ollama, LiteLLM |
| Styling | Tailwind CSS |
| Package Manager | npm workspaces |

## Development Workflow

### Starting Development

```bash
# Terminal 1: Start services
docker-compose up -d postgres ollama

# Terminal 2: Start dev server
npm run dev

# Terminal 3 (optional): Drizzle Studio
npm run db:studio
```

### Common Tasks

```bash
# Type checking
npm run type-check

# Linting
npm run lint

# Code formatting
npm run format

# Database
npm run db:push       # Apply migrations
npm run db:generate   # Create migrations
npm run db:studio     # Visual database viewer

# Testing
npm run test          # Run tests
npm run test:watch    # Watch mode

# Build
npm run build         # Build all packages
npm run start         # Start production server
```

## API Endpoints

### Health
- `GET /api/health` - Check if API is running and database connected

### Protocols
- `GET /api/protocols?user_id=1` - List user's protocols
- `POST /api/protocols` - Create new protocol
- `GET /api/protocols/:id` - Get protocol details
- `PUT /api/protocols/:id` - Update protocol
- `DELETE /api/protocols/:id` - Delete protocol
- `POST /api/protocols/generate` - Generate protocol (Week 3+)

### Skills
- `GET /api/skills` - List all skills
- `GET /api/skills?domain=pcr` - Filter by domain
- `POST /api/skills` - Create new skill

## Database Schema

### users
```sql
id (serial PK)
email (varchar, unique)
name (varchar)
subscriptionTier (varchar)
createdAt (timestamp)
updatedAt (timestamp)
```

### protocols
```sql
id (serial PK)
userId (FK → users)
domain (varchar)
title (varchar)
userPrompt (text)
generatedNotebook (jsonb)
status (varchar)
errorMessage (text)
executionTimeMs (integer)
createdAt (timestamp)
updatedAt (timestamp)
```

### protocol_versions
```sql
id (serial PK)
protocolId (FK → protocols)
version (integer)
notebookJson (jsonb)
executionLog (text)
simulationResultsJson (jsonb)
createdAt (timestamp)
```

### skills
```sql
id (serial PK)
domain (varchar)
skillName (varchar)
version (varchar)
yamlFrontmatter (text)
successRatePercent (float)
createdByUserId (FK → users, nullable)
createdAt (timestamp)
```

### domain_templates
```sql
id (serial PK)
domain (varchar, unique)
systemPrompt (text)
jsonSchema (jsonb)
governingEquations (text)
exampleParametersJson (jsonb)
createdAt (timestamp)
```

## Environment Variables

See [.env.example](.env.example) for all variables.

Required for local development:
```
DATABASE_URL=postgresql://quanticle:quanticle_dev_password@localhost:5432/quanticle_mvp
LITELLM_BASE_URL=http://localhost:11434/v1
LITELLM_MODEL=qwen2.5-coder:7b
```

## Troubleshooting

### Database connection refused
```bash
# Ensure PostgreSQL is running
docker-compose up -d postgres
docker-compose logs postgres
```

### Ollama connection refused
```bash
# Ensure Ollama is running
docker-compose up -d ollama

# Pull the model
docker exec quanticle-ollama ollama pull qwen2.5-coder:7b
```

### Port already in use
```bash
# Check what's using the port
lsof -i :3000   # Next.js
lsof -i :5432   # PostgreSQL
lsof -i :11434  # Ollama
```

### TypeScript errors
```bash
npm run type-check
# Fix any errors, then:
npm run build
```

### npm workspace issues
```bash
rm -rf node_modules package-lock.json
npm install
npm run type-check
```

## Testing

### Manual API Testing

```bash
# Make the test script executable
chmod +x scripts/test-api.sh scripts/test-db.sh

# Test API endpoints
./scripts/test-api.sh

# Test database
./scripts/test-db.sh

# Or use curl directly
curl http://localhost:3000/api/health
```

### Frontend Testing

```bash
# Start dev server
npm run dev

# Open http://localhost:3000 in browser
```

## Deployment

Production deployment (Week 6+):
- Vercel for frontend
- Railway/Render for backend
- Neon for PostgreSQL
- Ollama on separate server or cloud service

## Documentation

- [WEEK_1_SETUP_GUIDE.md](WEEK_1_SETUP_GUIDE.md) - Complete setup instructions
- [WEEK_1_IMPLEMENTATION.md](WEEK_1_IMPLEMENTATION.md) - Implementation checklist
- [REBUILD_PLAN.md](REBUILD_PLAN.md) - Overall rebuild plan

## Getting Help

1. Check the troubleshooting guides in each WEEK_*.md file
2. Check Docker logs: `docker-compose logs`
3. Check application logs: `npm run dev` terminal output
4. Check the code comments and README.md files in each package

## Code Standards

- TypeScript strict mode enabled
- Prettier for formatting (run `npm run format`)
- ESLint for linting (run `npm run lint`)
- No `any` types
- All async functions have proper error handling
- All API endpoints return standardized JSON responses

## Contributing

All contributions should:
1. Follow the code standards above
2. Have proper TypeScript types
3. Include error handling
4. Be tested before submitting
5. Update documentation if needed

## Next Steps

1. Complete Week 1 setup
2. Run all verification scripts
3. Start with Week 2 API implementation
4. Then Week 3 protocol generation
5. Then Week 4+ frontend and deployment

---

**Remember**: Build thoroughly, test everything, and make sure each piece actually works before moving to the next!
