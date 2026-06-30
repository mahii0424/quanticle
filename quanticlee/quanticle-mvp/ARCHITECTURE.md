# Quanticle Architecture

## Overview

Quanticle is a full-stack AI protocol generator built with:
- **Frontend**: Next.js 16 with React 18
- **Backend**: Node.js services
- **Database**: PostgreSQL (Neon)
- **LLM**: Ollama (local) via LiteLLM gateway
- **Authentication**: Supabase

## System Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                    CLIENT (Browser)                          │
│  React Components | Chat UI | Protocol Display               │
└────────────────────┬─────────────────────────────────────────┘
                     │ HTTP/REST
┌────────────────────▼─────────────────────────────────────────┐
│              NEXT.JS API ROUTES (Backend)                    │
│  /api/protocols/generate                                      │
│  /api/protocols/:id                                           │
│  /api/skills                                                  │
│  /api/auth                                                    │
└────────────────────┬─────────────────────────────────────────┘
                     │
    ┌────────────────┼────────────────┐
    ▼                ▼                ▼
┌───────────────┐ ┌─────────────┐ ┌──────────────┐
│ Protocol Gen  │ │  Database   │ │ Supabase     │
│ Service       │ │ (Postgres)  │ │ (Auth)       │
│               │ │             │ │              │
│ Stages 1-7    │ │ Users       │ │ JWT Tokens   │
│               │ │ Protocols   │ │ Sessions     │
└───────┬───────┘ │ Skills      │ └──────────────┘
        │         │ Templates   │
        │         └─────────────┘
        │
    ┌───▼──────────────────┐
    │  LiteLLM Gateway     │
    │  (Multi-model)       │
    └───┬──────────────────┘
        │
    ┌───▼──────────────────┐
    │   Ollama (Local)     │
    │   qwen2.5-coder:7b   │
    └──────────────────────┘
```

## Data Flow: Protocol Generation

```
User Input (Chat)
    │
    ├─→ [Stage 1: User Prompt]
    │   Input: Plain English description
    │   Output: Validated user prompt
    │
    ├─→ [Stage 2: Domain Classifier]
    │   Input: User prompt
    │   Logic: Keyword matching
    │   Output: domain ('pcr', 'enzyme-kinetics', etc.)
    │
    ├─→ [Stage 3: Prompt Builder]
    │   Input: domain, user prompt
    │   Logic: Fetch domain template, inject equations
    │   Output: System + User prompt for LLM
    │
    ├─→ [Stage 4: LLM Call]
    │   Input: System prompt, User prompt
    │   Provider: Ollama via LiteLLM
    │   Output: JSON response
    │
    ├─→ [Stage 5: Pydantic Validator]
    │   Input: JSON response
    │   Logic: Zod schema validation
    │   Output: Validated protocol object
    │
    ├─→ [Stage 6: Notebook Generator]
    │   Input: Validated protocol
    │   Logic: nbformat cell construction
    │   Output: .ipynb file
    │
    ├─→ [Stage 7: Sandbox Execution]
    │   Input: Notebook code
    │   Logic: Python subprocess
    │   Output: Execution log + plots
    │
    └─→ Database Save
        Output: Saved protocol with status
```

## Directory Organization

### `/apps/web` - Next.js Frontend
```
apps/web/
├── app/                          # App Router
│   ├── layout.tsx               # Root layout
│   ├── page.tsx                 # Home page
│   ├── api/
│   │   ├── protocols/
│   │   │   ├── route.ts         # GET/POST /api/protocols
│   │   │   ├── generate/
│   │   │   │   └── route.ts     # POST /api/protocols/generate
│   │   │   ├── [id]/
│   │   │   │   ├── route.ts     # GET /api/protocols/:id
│   │   │   │   └── download/
│   │   │   │       └── route.ts # GET /api/protocols/:id/download
│   │   ├── skills/
│   │   │   └── route.ts         # GET /api/skills
│   │   └── auth/
│   │       ├── login/route.ts
│   │       ├── signup/route.ts
│   │       └── logout/route.ts
│   └── dashboard/               # Protected routes
│
├── components/                   # Reusable React components
│   ├── ProtocolChat.tsx         # Chat interface
│   ├── ProtocolDisplay.tsx      # Protocol viewer
│   ├── ProtocolEditor.tsx       # Notebook editor
│   ├── ui/                      # shadcn/ui components
│   └── common/                  # Shared components
│
├── lib/                          # Utilities
│   ├── database/
│   │   ├── index.ts             # Drizzle client
│   │   └── schema.ts            # Table definitions
│   ├── api/
│   │   └── client.ts            # API helper functions
│   ├── auth/
│   │   └── client.ts            # Supabase client
│   └── utils/
│       ├── validators.ts        # Input validation
│       └── helpers.ts           # Utility functions
│
└── public/                       # Static assets
```

### `/services/protocol-generator` - Core Pipeline
```
services/protocol-generator/
├── src/
│   ├── index.ts                 # Entry point
│   ├── types.ts                 # Type definitions
│   ├── stages/
│   │   ├── domain-classifier.ts # Stage 2
│   │   ├── prompt-builder.ts    # Stage 3
│   │   ├── llm-call.ts          # Stage 4
│   │   ├── validator.ts         # Stage 5
│   │   ├── notebook-generator.ts # Stage 6
│   │   └── sandbox-executor.ts  # Stage 7
│   ├── integrations/
│   │   ├── litellm.ts           # LLM gateway
│   │   ├── tellurium.ts         # SBML generation
│   │   └── combine-archive.ts   # OMEX export
│   └── pipeline.ts              # Orchestrate stages 1-7
│
└── __tests__/
    ├── stages.test.ts           # Unit tests
    └── pipeline.test.ts         # Integration tests
```

### `/packages` - Shared Code
```
packages/
├── types/                        # Shared TypeScript types
│   └── src/
│       ├── index.ts
│       ├── protocol.ts
│       ├── notebook.ts
│       └── domain.ts
│
└── schemas/                      # Zod validation schemas
    └── src/
        ├── index.ts
        ├── protocol.ts           # Protocol validation
        └── skill.ts              # Skill validation
```

### `/config` - Configuration
```
config/
├── domains/                      # Domain-specific configs
│   ├── pcr.ts
│   ├── enzyme-kinetics.ts
│   ├── sir.ts
│   ├── monte-carlo.ts
│   └── population-genetics.ts
│
└── prompts/                      # System prompts
    └── (auto-generated from DB)
```

## Database Schema

### Users
```typescript
users {
  id: serial (PK)
  email: text (UNIQUE, NOT NULL)
  name: text
  subscription_tier: text (free|professional|enterprise)
  created_at: timestamp
  updated_at: timestamp
}
```

### Protocols
```typescript
protocols {
  id: serial (PK)
  user_id: integer (FK users)
  domain: text (pcr|enzyme-kinetics|sir|monte-carlo|population-genetics)
  title: text
  user_prompt: text
  generated_notebook: text (JSON)
  status: text (draft|executing|complete|error)
  error_message: text
  execution_time_ms: integer
  created_at: timestamp
  updated_at: timestamp
}
```

### Protocol Versions
```typescript
protocol_versions {
  id: serial (PK)
  protocol_id: integer (FK protocols)
  version: integer
  notebook_json: text
  execution_log: text
  simulation_results_json: text
  created_at: timestamp
}
```

### Skills
```typescript
skills {
  id: serial (PK)
  domain: text
  skill_name: text
  version: text (semantic)
  yaml_frontmatter: text
  success_rate_percent: integer
  created_by_user_id: integer (FK users)
  created_at: timestamp
}
```

### Domain Templates
```typescript
domain_templates {
  id: serial (PK)
  domain: text
  system_prompt: text
  json_schema: text
  governing_equations: text
  example_parameters_json: text
  created_at: timestamp
}
```

## Authentication Flow

```
User → Signup/Login
  │
  ├─→ Supabase Auth
  │   ├─ OAuth/Email
  │   └─ Generate JWT
  │
  ├─→ Store JWT in HTTP-only Cookie
  │
  ├─→ Set User Context
  │   └─ React Context / Zustand
  │
  └─→ Protected API Routes
      ├─ Verify JWT
      ├─ Get user_id from token
      └─ Scope database queries to user_id
```

## API Contract

### Generate Protocol
```
POST /api/protocols/generate
Content-Type: application/json

{
  "prompt": "Generate a PCR protocol for a 500bp fragment",
  "user_id": 123
}

Response:
{
  "protocol": {
    "id": 456,
    "domain": "pcr",
    "title": "PCR Amplification",
    "generated_notebook": "{...}",
    "status": "complete",
    "created_at": "2026-06-20T..."
  },
  "execution": {
    "success": true,
    "duration_ms": 2500,
    "plots": [...]
  }
}
```

### List Protocols
```
GET /api/protocols?user_id=123&domain=pcr

Response:
[
  {
    "id": 456,
    "domain": "pcr",
    "title": "PCR Amplification",
    "status": "complete",
    "created_at": "2026-06-20T..."
  },
  ...
]
```

### Get Skills
```
GET /api/skills?domain=pcr

Response:
[
  {
    "id": 1,
    "skill_name": "pcr-protocol-generation",
    "version": "1.0.0",
    "success_rate_percent": 95,
    "yaml_frontmatter": "..."
  },
  ...
]
```

## Environment Configuration

### Frontend (.env.local)
- `NEXT_PUBLIC_SUPABASE_URL` - Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` - Public auth key
- `NEXT_PUBLIC_APP_URL` - App domain

### Backend (API Routes)
- `DATABASE_URL` - PostgreSQL connection
- `SUPABASE_SERVICE_ROLE_KEY` - Server auth key
- `LITELLM_MODEL` - Model identifier
- `LITELLM_BASE_URL` - Ollama endpoint

## Development Tools

### Database
- **Drizzle Kit**: Schema migrations and introspection
- **Drizzle Studio**: Web UI for database management

### Testing
- **Vitest**: Unit and integration tests
- **@testing-library/react**: Component testing

### Code Quality
- **ESLint**: Linting
- **Prettier**: Code formatting
- **TypeScript**: Type checking

## Deployment Strategy

### Development
- Local Next.js dev server
- Local PostgreSQL
- Local Ollama

### Staging
- Vercel (frontend preview)
- Neon (PostgreSQL)
- Ollama on staging server

### Production
- Vercel (frontend + API)
- Neon (PostgreSQL)
- Ollama on production server (or cloud LLM API)

## Performance Considerations

1. **LLM Caching**: Ollama models cached after first load
2. **Database Indexing**: Indexes on user_id, domain, created_at
3. **API Response Caching**: Use HTTP cache headers
4. **Protocol Versioning**: Store versions for history/comparison

## Security Considerations

1. **Authentication**: JWT tokens via Supabase
2. **Authorization**: user_id scoping on all queries
3. **Validation**: Zod schemas for all inputs
4. **Secrets**: .env.local not committed to git
5. **CORS**: Configured for frontend domain only
6. **SQL Injection**: Prevented by Drizzle ORM parameterization

## Future Scalability

### Week 9-12 (Phase 1)
- Multi-agent orchestration (Feynman pattern)
- Skill auto-creation after successful protocols

### Week 13-16
- Deep-Research integration for iterative refinement
- Marketplace for skill discovery

### Week 17+
- Enterprise SSO integration
- Custom LLM fine-tuning
- Distributed protocol generation

---

*Last Updated: 2026-06-20*
