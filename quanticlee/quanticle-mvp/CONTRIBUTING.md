# Contributing to Quanticle

Thank you for contributing to Quanticle! This guide explains how to work on the project effectively.

## Development Workflow

### 1. Create a Feature Branch

```bash
# Branch naming: feature/description or fix/description
git checkout -b feature/add-pcr-domain
git checkout -b fix/validation-error
```

### 2. Make Changes

```bash
# Make your code changes
# Run tests frequently
npm test

# Run linting
npm run lint

# Run type checking
npm run type-check
```

### 3. Commit Changes

```bash
# Stage changes
git add apps/web/components/ProtocolChat.tsx

# Write clear commit message (see conventions below)
git commit -m "feat: add protocol chat component"

# Push to your fork
git push origin feature/add-pcr-domain
```

### 4. Create Pull Request

1. Push branch to GitHub
2. Create PR with descriptive title
3. Fill out PR template (auto-generated)
4. Request review from maintainers
5. Address feedback

### 5. Merge

Once approved:
```bash
# Rebase and merge (keeps history clean)
git checkout main
git pull origin main
git rebase origin/feature/add-pcr-domain
git push origin main
```

## Code Style

### TypeScript

- Use strict mode (`strict: true` in tsconfig)
- No `any` types - use proper types
- Use `const` by default, `let` only when needed
- No `var` - ever

```typescript
// ✅ Good
const user: User = await getUser(id)
const [count, setCount] = useState<number>(0)

// ❌ Bad
const user = await getUser(id)
const [count, setCount] = useState(0) // Type unclear
var user = await getUser(id)
```

### React Components

- Use functional components only
- Use hooks for state management
- Extract complex logic to custom hooks
- Memoize expensive components with `React.memo`

```typescript
// ✅ Good
export function ProtocolChat() {
  const [messages, setMessages] = useState<Message[]>([])
  
  const handleSubmit = useCallback((text: string) => {
    setMessages(prev => [...prev, { text }])
  }, [])
  
  return <div>...</div>
}

// ❌ Bad
class ProtocolChat extends React.Component {
  // Class components less preferred
}
```

### Database Queries

Use Drizzle ORM - never raw SQL:

```typescript
// ✅ Good
const protocol = await db
  .select()
  .from(protocols)
  .where(eq(protocols.id, id))
  .limit(1)

// ❌ Bad
const result = await db.query('SELECT * FROM protocols WHERE id = ' + id)
```

### Testing

- Write tests for new features
- Test happy path AND error cases
- Use descriptive test names

```typescript
// ✅ Good
describe('Protocol Validator', () => {
  it('should accept valid protocol with all required fields', () => {
    const valid = { title: 'PCR', overview: 'Long overview...', ... }
    expect(() => validateProtocol(valid)).not.toThrow()
  })
  
  it('should reject protocol with missing overview', () => {
    const invalid = { title: 'PCR', ... }
    expect(() => validateProtocol(invalid)).toThrow()
  })
})
```

## Commit Message Conventions

Use Conventional Commits format:

```
type(scope): subject

body (optional)
footer (optional)
```

**Types**:
- `feat` - New feature
- `fix` - Bug fix
- `docs` - Documentation
- `style` - Code style (no logic change)
- `refactor` - Code reorganization
- `test` - Test changes
- `chore` - Build, deps, tooling

**Scope**: (optional) area affected
- `frontend`, `backend`, `db`, `auth`, `api`, etc.

**Examples**:
```
feat(protocol-generator): add pcr domain support
fix(validator): handle edge case in parameter validation
docs: update setup guide with troubleshooting section
test(stages): add integration tests for pipeline
```

## Pull Request Template

```markdown
## Description
Clear explanation of what changed and why.

## Related Issue
Fixes #123

## Changes
- Added PCR domain classifier
- Updated prompt templates
- Added validation tests

## Testing
- [ ] Unit tests pass
- [ ] Integration tests pass
- [ ] Manual testing completed
- [ ] No regressions identified

## Screenshots (if UI change)
[Add screenshots if applicable]

## Checklist
- [ ] Code follows style guidelines
- [ ] TypeScript compiles without errors
- [ ] Tests pass locally
- [ ] No breaking changes
- [ ] Documentation updated
```

## Testing Guidelines

### Unit Tests

Test individual functions in isolation:

```typescript
// tests/stages.test.ts
import { classifyDomain } from '../src/stages/domain-classifier'

describe('Domain Classifier', () => {
  it('should classify PCR prompts correctly', () => {
    expect(classifyDomain('PCR amplification')).toBe('pcr')
  })
  
  it('should throw on unknown domain', () => {
    expect(() => classifyDomain('make sandwich')).toThrow()
  })
})
```

### Integration Tests

Test multiple components together:

```typescript
// tests/pipeline.test.ts
describe('Protocol Generation Pipeline', () => {
  it('should generate valid protocol for PCR prompt', async () => {
    const result = await protocolGeneratorPipeline('PCR 500bp')
    
    expect(result.domain).toBe('pcr')
    expect(result.notebook).toBeDefined()
    expect(result.execution.success).toBe(true)
  })
})
```

### Running Tests

```bash
# Run all tests
npm test

# Run specific test file
npm test -- stages.test.ts

# Watch mode (re-run on changes)
npm test -- --watch

# Coverage report
npm test -- --coverage
```

## Code Review Process

### For Authors

- Keep PR focused (one feature)
- Write clear commit messages
- Add tests for new code
- Request review when ready
- Respond to feedback promptly

### For Reviewers

- Check logic correctness
- Verify test coverage
- Look for performance issues
- Ensure style consistency
- Ask clarifying questions

**Approval criteria**:
- ✅ Tests pass
- ✅ Type checking passes
- ✅ Code review approved
- ✅ Documentation updated
- ✅ No conflicts with main

## Release Process

### Version Numbering

Use Semantic Versioning: `MAJOR.MINOR.PATCH`
- `MAJOR`: Breaking changes
- `MINOR`: New features
- `PATCH`: Bug fixes

### Updating Version

```bash
# In package.json root
npm version patch     # 0.1.0 → 0.1.1
npm version minor     # 0.1.0 → 0.2.0
npm version major     # 0.1.0 → 1.0.0

# This creates git tag automatically
git push origin main --tags
```

## Performance Guidelines

### Frontend
- Lazy load components
- Memoize expensive renders
- Use `useCallback` for handlers
- Minimize bundle size

### Backend
- Index database queries
- Cache Ollama model loads
- Use connection pooling
- Profile slow endpoints

### General
- Avoid N+1 queries
- Use pagination for large datasets
- Compress API responses
- Monitor performance in production

## Documentation

### Code Comments
Only for **why**, not what:

```typescript
// ❌ Bad - what is obvious from code
const user = getUser(id)  // Get user by id

// ✅ Good - why is not obvious
// Subtract 3°C from Tm: standard PCR practice balances specificity
// and yield. If Tm >70°C, subtract 5°C instead for high-GC templates
const annealingTemp = tm - 3
```

### File Headers
Not needed for MVP, add only for complex modules:

```typescript
/**
 * Protocol Generator Pipeline
 * 
 * Orchestrates stages 1-7 of protocol generation:
 * 1. User Prompt → 2. Domain Classification → 3. Prompt Building →
 * 4. LLM Call → 5. Validation → 6. Notebook Gen → 7. Execution
 */
```

### README/Docs
Keep up-to-date with code changes:
- API endpoints documented
- Setup instructions accurate
- Examples runnable
- Architecture diagrams current

## Debugging Tips

### Frontend
```typescript
// Use React DevTools
// Enable component profiler
// Check network tab for API calls

// Debug state
console.log('Current messages:', messages)
```

### Backend
```typescript
// Add detailed logging
console.log('LLM input:', systemPrompt)
console.log('LLM response:', response)

// Check database queries
npm run db:studio

// Profile performance
console.time('protocol-generation')
// ... code ...
console.timeEnd('protocol-generation')
```

### Database
```bash
# Connect to database
psql $DATABASE_URL

# View table structure
\d protocols

# Run queries
SELECT * FROM protocols LIMIT 10;

# Check indexes
\d+ protocols
```

## Common Issues

### "TypeScript error: property not found"
- Run `npm run type-check`
- Ensure types are exported from packages/types
- Check tsconfig paths are correct

### "Port already in use"
```bash
lsof -i :3000  # Find process
kill -9 <PID>  # Kill it
```

### "Database migrations failed"
```bash
npm run db:push -- --force
# Only for development! Don't use in production.
```

### "Ollama model not found"
```bash
ollama pull qwen2.5-coder:7b
ollama list
```

## Questions?

- Check existing GitHub issues
- Read ARCHITECTURE.md
- Ask in team Discord/Slack
- Create a discussion thread

---

**Last Updated**: 2026-06-20
**Current Sprint**: Week 1/8 (MVP Foundation)
