# Quanticle MVP - AI-Powered Protocol Generator

A full-stack AI platform for generating, simulating, and validating scientific research protocols with conversational interface.

## Quick Start

### Prerequisites
- Node.js 18+ and npm 9+
- PostgreSQL database (Neon recommended)
- Ollama running locally (for MVP)

### 1. Setup Environment

```bash
# Clone and install dependencies
npm install

# Create .env.local from template
cp .env.example .env.local

# Edit .env.local with your configuration
# - DATABASE_URL (get from Neon)
# - SUPABASE keys (get from Supabase)
# - OLLAMA running at http://localhost:11434
```

### 2. Setup Database

```bash
# Run migrations
npm run db:push

# (Optional) Open Drizzle Studio to view database
npm run db:studio
```

### 3. Start Development

```bash
# Terminal 1: Frontend development server
cd apps/web
npm run dev

# Terminal 2: Watch protocol-generator service
cd services/protocol-generator
npm run dev
```

Open http://localhost:3000 in your browser.

## Project Structure

```
quanticle-mvp/
├── apps/
│   └── web/                    # Next.js frontend
│       ├── app/               # App router pages
│       ├── components/        # React components
│       ├── lib/
│       │   ├── database/      # Drizzle ORM schema
│       │   ├── api/           # API client
│       │   └── utils/
│       └── public/
│
├── services/
│   ├── protocol-generator/    # Core pipeline (Stages 1-7)
│   │   ├── src/stages/       # Stage implementations
│   │   ├── src/integrations/ # LLM, Tellurium, etc.
│   │   └── __tests__/
│   ├── sandbox-executor/      # Sandbox execution service
│   └── skill-registry/        # Skill management
│
├── packages/
│   ├── types/                 # Shared TypeScript types
│   └── schemas/               # Zod validation schemas
│
└── config/
    ├── prompts/              # Domain-specific prompts
    └── domains/              # Domain configurations

```

## Database Schema

The application uses PostgreSQL with Drizzle ORM. Key tables:

- **users** - User accounts with subscription tier
- **protocols** - Generated protocols with metadata
- **protocol_versions** - Version history of protocols
- **skills** - Domain-specific skill registry
- **domain_templates** - System prompts and JSON schemas per domain

## Development Workflow

### Running Tests

```bash
# All tests
npm test

# Specific package
npm -w @quanticle/protocol-generator test

# Watch mode
npm test -- --watch
```

### Code Quality

```bash
# Lint all code
npm run lint

# Format code
npm run format

# Type check
npm run type-check
```

### Database Migrations

```bash
# Generate new migration
npm run db:generate

# Apply migrations
npm run db:push

# View database UI
npm run db:studio
```

## Environment Setup Details

### PostgreSQL (Neon)
1. Create account at https://neon.tech
2. Create new project
3. Copy connection string to DATABASE_URL in .env.local

### Supabase (Authentication)
1. Create project at https://supabase.com
2. Go to Settings → API
3. Copy URL and anon key to NEXT_PUBLIC_* variables
4. Copy service role key to SUPABASE_SERVICE_ROLE_KEY

### Ollama (Local LLM)
1. Install from https://ollama.ai
2. Pull model: `ollama pull qwen2.5-coder:7b`
3. Start: `ollama serve`
4. Verify at http://localhost:11434/api/tags

## API Endpoints

### Protocol Generation
- `POST /api/protocols/generate` - Generate new protocol
- `GET /api/protocols` - List user's protocols
- `GET /api/protocols/:id` - Get protocol details
- `GET /api/protocols/:id/download` - Download as OMEX

### Skills
- `GET /api/skills` - List all skills
- `GET /api/skills?domain=pcr` - Filter by domain

### Authentication
- `POST /api/auth/login` - Login with email
- `POST /api/auth/logout` - Logout
- `POST /api/auth/signup` - Create account

## Architecture

```
┌─────────────────────────────────┐
│   Frontend (Next.js + React)    │
│   Chat UI | Protocol Display    │
└────────────┬────────────────────┘
             │ REST API
┌────────────▼────────────────────┐
│     Backend (Node.js)            │
│  Protocol Generation Pipeline    │
└────────────┬────────────────────┘
             │
    ┌────────┼────────┐
    ▼        ▼        ▼
  Ollama  Tellurium Database
  (LLM)   (SBML)    (Postgres)
```

## Configuration

### Adding a New Domain

1. Create domain configuration in `config/domains/`
2. Add domain template to database with:
   - System prompt
   - Governing equations
   - JSON schema
   - Example parameters
3. Add keywords to domain classifier
4. Create SKILL.md documentation

## Contributing

1. Branch off `main` with descriptive name: `git checkout -b feature/add-mcmc-domain`
2. Make changes and test locally
3. Run `npm run lint && npm run type-check && npm test`
4. Create PR with detailed description

## Troubleshooting

### Database Connection Error
```
Error: connect ECONNREFUSED
```
- Verify DATABASE_URL in .env.local
- Check Neon project is active
- Test connection: `psql <DATABASE_URL>`

### Ollama Not Found
```
Error: Model 'local/ollama-qwen2.5-coder:7b' not found
```
- Install Ollama: https://ollama.ai/download
- Pull model: `ollama pull qwen2.5-coder:7b`
- Start server: `ollama serve`
- Verify: curl http://localhost:11434/api/tags

### TypeScript Errors
```bash
# Clear cache and rebuild
rm -rf node_modules .next dist
npm install
npm run type-check
```

## Performance Tips

- Ollama models are cached after first load (~2GB)
- Database queries are cached with Drizzle ORM
- Protocol generation typically takes 10-30 seconds
- Simulation execution runs in isolated sandbox

## Deployment

See [DEPLOYMENT.md](./docs/DEPLOYMENT.md) for production deployment guide.

## License

MIT

## Support

For issues and questions:
1. Check [docs/](./docs/) directory
2. Search existing GitHub issues
3. Create new issue with detailed description and logs

---

**Status**: MVP Development (Week 1/8)
**Last Updated**: 2026-06-20
