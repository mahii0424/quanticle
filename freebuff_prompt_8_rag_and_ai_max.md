# Freebuff Prompt — RAG System + Maximum AI Intelligence (Zero Cost)

## WHAT THIS BUILDS

A full Retrieval-Augmented Generation (RAG) system using:
- **Supabase pgvector** (already free on our plan) — stores paper embeddings
- **HuggingFace Inference API** (free, no credit card) — generates embeddings via `sentence-transformers/all-MiniLM-L6-v2`
- **PubMed E-utilities** (already have key, free) — source of scientific knowledge
- **Zero new paid services**

After this, every AI call automatically retrieves the most relevant real PubMed papers for the user's question and injects them into the prompt. The AI responds grounded in actual published science — not just its training data.

Additionally: inject `buildResearchContext` into every remaining AI call that currently has no context, and upgrade the remaining tools to use `callAIStructured` for rich visual responses.

## GROUND RULES

- `tsc --noEmit` zero errors after every task
- No new npm packages unless explicitly specified
- HuggingFace Inference API is free — use `https://api-inference.huggingface.co/models/sentence-transformers/all-MiniLM-L6-v2`
- Store `HUGGINGFACE_API_KEY` in `.env` — add placeholder: `HUGGINGFACE_API_KEY=your_hf_token_here` (user gets free token at huggingface.co/settings/tokens)

---

## TASK 1 — ENABLE PGVECTOR IN SUPABASE + CREATE EMBEDDINGS TABLE

Add this SQL as a comment block at the top of `server.ts` near the other SQL comments:

```sql
-- Run in Supabase SQL Editor ONCE to enable RAG:

-- 1. Enable pgvector extension
create extension if not exists vector;

-- 2. Paper embeddings cache table
create table if not exists paper_embeddings (
  id uuid default uuid_generate_v4() primary key,
  pmid text unique not null,
  title text,
  abstract text,
  authors text,
  year int,
  journal text,
  embedding vector(384),  -- all-MiniLM-L6-v2 outputs 384 dimensions
  created_at timestamptz default now()
);

-- 3. Index for fast similarity search (cosine distance)
create index if not exists paper_embeddings_embedding_idx
  on paper_embeddings
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

-- 4. No RLS needed — this is a shared knowledge base (not user-specific)
```

---

## TASK 2 — BUILD THE EMBEDDING ENGINE (server.ts)

Add these functions to `server.ts` after `buildResearchContext`:

```typescript
const HF_API_KEY = process.env.HUGGINGFACE_API_KEY || '';
const HF_EMBED_URL = 'https://api-inference.huggingface.co/models/sentence-transformers/all-MiniLM-L6-v2';

// Generate embedding vector for a text string
async function getEmbedding(text: string): Promise<number[] | null> {
  if (!HF_API_KEY || HF_API_KEY.includes('your_hf')) {
    console.warn('[RAG] HuggingFace API key not configured — skipping embedding');
    return null;
  }
  try {
    // Truncate to 512 tokens (~2000 chars) — model limit
    const truncated = text.slice(0, 2000);
    const response = await fetch(HF_EMBED_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${HF_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ inputs: truncated }),
    });
    if (!response.ok) {
      // HF free tier sometimes returns 503 (model loading) — just skip
      console.warn(`[RAG] HuggingFace returned ${response.status} — skipping`);
      return null;
    }
    const data = await response.json() as number[];
    return Array.isArray(data) ? data : null;
  } catch (err) {
    console.warn('[RAG] Embedding failed:', err);
    return null;
  }
}

// Store a PubMed paper's embedding in Supabase (upsert by PMID)
async function storePaperEmbedding(paper: {
  pmid: string; title: string; abstract: string;
  authors: string; year: number; journal: string;
}): Promise<void> {
  const textToEmbed = `${paper.title}. ${paper.abstract}`;
  const embedding = await getEmbedding(textToEmbed);
  if (!embedding) return;

  await supabaseAdmin.from('paper_embeddings').upsert({
    pmid: paper.pmid,
    title: paper.title,
    abstract: paper.abstract,
    authors: paper.authors,
    year: paper.year,
    journal: paper.journal,
    embedding: JSON.stringify(embedding),  // pgvector accepts JSON array string
  }, { onConflict: 'pmid' });
  console.log(`[RAG] Stored embedding for PMID ${paper.pmid}`);
}

// Retrieve the top-K most relevant papers for a query
async function retrieveRelevantPapers(query: string, topK: number = 5): Promise<Array<{
  pmid: string; title: string; abstract: string; authors: string; year: number; journal: string; similarity: number;
}>> {
  const queryEmbedding = await getEmbedding(query);
  if (!queryEmbedding) return [];

  try {
    // pgvector cosine similarity search
    const { data, error } = await supabaseAdmin.rpc('match_papers', {
      query_embedding: JSON.stringify(queryEmbedding),
      match_threshold: 0.3,
      match_count: topK,
    });
    if (error) {
      console.warn('[RAG] Vector search failed:', error.message);
      return [];
    }
    return (data || []).map((row: any) => ({
      pmid: row.pmid,
      title: row.title,
      abstract: row.abstract,
      authors: row.authors,
      year: row.year,
      journal: row.journal,
      similarity: row.similarity,
    }));
  } catch (err) {
    console.warn('[RAG] Retrieval failed:', err);
    return [];
  }
}

// Format retrieved papers for injection into a prompt
function formatRetrievedPapersForPrompt(papers: Array<{
  pmid: string; title: string; abstract: string; authors: string; year: number; similarity: number;
}>): string {
  if (!papers.length) return '';
  const lines = [
    '--- RETRIEVED SCIENTIFIC EVIDENCE (from PubMed via semantic search) ---',
    'The following real published papers are relevant to this query. Use them to ground your response in actual evidence. Cite them by PMID when making claims.',
    '',
  ];
  papers.forEach((p, i) => {
    lines.push(`[${i + 1}] PMID:${p.pmid} | "${p.title}" | ${p.authors} | ${p.year} | Relevance: ${(p.similarity * 100).toFixed(0)}%`);
    lines.push(`Abstract: ${p.abstract.slice(0, 400)}...`);
    lines.push('');
  });
  lines.push('--- END RETRIEVED EVIDENCE ---');
  return lines.join('\n');
}
```

Also add the Supabase RPC function to the SQL comment block:

```sql
-- 5. Vector similarity search function (add this too)
create or replace function match_papers(
  query_embedding vector(384),
  match_threshold float,
  match_count int
)
returns table (
  pmid text,
  title text,
  abstract text,
  authors text,
  year int,
  journal text,
  similarity float
)
language sql stable
as $$
  select
    pmid, title, abstract, authors, year, journal,
    1 - (embedding <=> query_embedding) as similarity
  from paper_embeddings
  where 1 - (embedding <=> query_embedding) > match_threshold
  order by embedding <=> query_embedding
  limit match_count;
$$;
```

---

## TASK 3 — WIRE RAG INTO EVERY MAJOR AI CALL (server.ts)

Create a new upgraded AI call wrapper that combines RAG retrieval + research context + structured output:

```typescript
async function callAIWithRAG(
  userQuery: string,         // the user's actual question (used for retrieval)
  prompt: string,            // the full user prompt 
  systemPrompt: string,
  toolName: string = 'general',
  context?: ResearchContext,
  useStructured: boolean = false,
  topK: number = 5
): Promise<string | StructuredAIResponse> {
  // 1. Retrieve relevant papers from vector DB
  const retrievedPapers = await retrieveRelevantPapers(userQuery, topK);
  
  // 2. Build augmented system prompt
  const contextBlock = context ? formatContextForPrompt(context) : '';
  const ragBlock = formatRetrievedPapersForPrompt(retrievedPapers);
  
  const augmentedSystemPrompt = [
    contextBlock,
    ragBlock,
    systemPrompt,
    retrievedPapers.length > 0
      ? `\n\nCITATION REQUIREMENT: You have been provided with real PubMed papers above. When making factual claims, cite the paper by writing [PMID:XXXXXXX] inline. If a retrieved paper is not relevant to this specific question, ignore it. Never fabricate citations.`
      : '',
  ].filter(Boolean).join('\n\n');

  if (useStructured) {
    return callAIStructured(prompt, augmentedSystemPrompt, toolName, context);
  }
  return callAI(prompt, augmentedSystemPrompt, toolName, false, undefined, context);
}
```

Now update these endpoints to use `callAIWithRAG` — replace their existing `callAI` / `callDeepResearchAI` calls:

**High priority — use RAG here (these benefit most from real paper evidence):**

1. `POST /api/ai/deep-research` — the DRAFT step (Step 3): replace `callDeepResearchAI(draftUserPrompt, ...)` with `callAIWithRAG(question, draftUserPrompt, draftSystemPrompt, 'deep-research', undefined, false, 8)`. The deep research pipeline already fetches PubMed papers via the API — also embed and store each one via `storePaperEmbedding` as they're fetched (fire-and-forget).

2. `POST /api/ai/literature-review` — synthesis step: replace `callDeepResearchAI(synthUserPrompt, ...)` with `callAIWithRAG(topic, synthUserPrompt, synthSystemPrompt, 'literature-review', undefined, false, 8)`. Also `storePaperEmbedding` for each PubMed paper found.

3. `POST /api/ai/copilot/chat` (Helix) — replace `callAI(...)` with `callAIWithRAG(userMessage, prompt, systemPrompt, 'helix', ctx, false, 4)`. The user's message is the query. This is the most important one — Helix will now respond with real paper citations.

4. `POST /api/ai/troubleshooting` (troubleshooting endpoint) — replace with `callAIWithRAG(troubleText, prompt, systemPrompt, 'troubleshooting', ctx, true, 5)`.

5. `POST /api/ai/peer-review` — replace with `callAIWithRAG(paperText.slice(0,200), prompt, systemPrompt, 'peer-review', ctx, true, 5)`.

6. `POST /api/ai/experimental-design` (or whatever the experimental design endpoint is named) — replace with `callAIWithRAG(hypothesis, prompt, systemPrompt, 'experimental-design', ctx, true, 5)`.

7. `POST /api/ai/simulation/build-model` — replace with `callAIWithRAG(description, prompt, systemPrompt, 'simulation', ctx, false, 3)`.

8. `POST /api/ai/gap` and `POST /api/ai/autopilot/synthesize` — replace AI calls with `callAIWithRAG`.

**After every paper is added via `POST /api/papers`:** fire-and-forget `storePaperEmbedding` for the newly added paper (use its title + abstract from the request body).

**After `POST /api/ai/summarize` completes:** fire-and-forget `storePaperEmbedding` using the extracted paper metadata and summary.

---

## TASK 4 — INJECT CONTEXT INTO ALL REMAINING BLIND AI CALLS (server.ts)

These calls currently have NO context injected. Fix all of them:

Find each one by searching for `await callAI(` and `await callDeepResearchAI(` that do NOT already have a `ctx` or `context` parameter. For each one:

1. Add `const ctx = await buildResearchContext(req.user.id);` at the start of the handler (if not already there)
2. Pass `ctx` as the last argument to the `callAI` / `callDeepResearchAI` call

The specific endpoints that still need this (confirmed from code audit):
- `POST /api/ai/literature-review` — `queryRes` call on line ~1349 (missing ctx)
- `POST /api/ai/peer-review` — missing ctx
- `POST /api/ai/autopilot/synthesize` — all 3 AI calls missing ctx
- `POST /api/ai/inventory/safety` — missing ctx
- `POST /api/ai/writing/suggest-continuation` — missing ctx
- `POST /api/ai/papers/connections` — missing ctx
- `POST /api/ai/onboarding/generate-roadmap` — missing ctx (use a lighter version — don't await full context here, just pass null)
- `POST /api/lessons/generate` — missing ctx
- `POST /api/ai/memory/extract` — missing ctx (low priority, can skip)
- `POST /api/ai/peer-review` — missing ctx
- `POST /api/ai/protocol/flowchart` — missing ctx
- Troubleshooting endpoint — missing ctx
- Experimental design endpoint — missing ctx
- Systematic review search string endpoint — missing ctx

---

## TASK 5 — UPGRADE REMAINING TOOLS TO STRUCTURED RESPONSES (server.ts + frontend)

The following endpoints still return plain markdown. Upgrade them to also return `{ structured: StructuredAIResponse }`:

**`POST /api/ai/peer-review`** — currently returns a JSON object parsed from markdown. Replace the AI call with `callAIWithRAG(..., true)` (structured=true). The structured response should include:
- `callout` blocks for each critical issue (color: red=fatal, amber=major, green=minor)
- `table` block: 5 review criteria vs rating (Novelty/Rigor/Claims/Reproducibility/Writing each rated 1-5)
- `next_steps` block with 3 specific revision suggestions
- `insight` block for the overall recommendation

**`POST /api/ai/troubleshooting`** (find the actual route name in server.ts) — Replace with structured. Should include:
- `callout` block for the root cause (color: red)
- `flowchart` block showing: Symptom → Likely Cause → Fix Step 1 → Fix Step 2 → Verify
- `table` block: What to check | Expected | Actual | Fix
- `next_steps` block

**`POST /api/ai/experimental-design`** — Replace with structured. Should include:
- `table` block: Variable Type | Name | How to Measure | Controls Needed
- `callout` blocks for potential sources of error
- `chart` block if the design involves numeric power analysis
- `next_steps` block

**`POST /api/ai/simulation/analyse`** — Already returns text. Upgrade to structured:
- `insight` blocks for anomalies detected
- `chart` block with the trend data if available
- `callout` for the most important finding
- `next_steps` suggesting what to change in the simulation

**Wire `AIResponseRenderer` into these frontend components** (they already exist, just haven't been updated):
- `ExperimentalDesign.tsx` — replace markdown output div with `<AIResponseRenderer response={response.structured} onNavigate={onSelectTab} />`
- `TroubleshootingMaterials.tsx` — already has `AIResponseRenderer` imported per previous session, confirm it's actually rendering structured responses when `response.structured` exists
- `PaperManagement.tsx` (peer review panel) — replace the existing severity-badge rendering with `<AIResponseRenderer response={response.structured} onNavigate={onSelectTab} />` when structured is available

---

## TASK 6 — RAG POPULATION: SEED THE VECTOR DB ON FIRST USE

When the deep research pipeline or literature review runs and fetches PubMed papers, store their embeddings. This is already specified in Task 3 but make it explicit:

In `POST /api/ai/deep-research`, after `papers` array is populated from PubMed EFetch (around line 1000), add:

```typescript
// Fire-and-forget: embed and store all fetched papers for future RAG retrieval
papers.forEach(paper => {
  storePaperEmbedding({
    pmid: paper.id,
    title: paper.title,
    abstract: paper.abstract,
    authors: paper.authors,
    year: paper.year,
    journal: paper.journal,
  }).catch(err => console.warn('[RAG] storePaperEmbedding failed:', err));
});
```

Do the same in `POST /api/ai/literature-review` after PubMed papers are fetched.

Also in `POST /api/papers` (when user manually adds a paper): if the paper has an abstract, store its embedding:
```typescript
// Fire-and-forget after successful paper insert
if (abstract) {
  storePaperEmbedding({
    pmid: doi || `user-${Date.now()}`,
    title: title || '',
    abstract,
    authors: authors || '',
    year: year || new Date().getFullYear(),
    journal: journal || '',
  }).catch(console.warn);
}
```

---

## TASK 7 — RAG STATS ENDPOINT + DASHBOARD INDICATOR

Add `GET /api/rag/stats` (requireAuth) to `server.ts`:

```typescript
app.get('/api/rag/stats', requireAuth, async (req: any, res) => {
  const { count } = await supabaseAdmin
    .from('paper_embeddings')
    .select('*', { count: 'exact', head: true });
  
  const hfConfigured = HF_API_KEY && !HF_API_KEY.includes('your_hf');
  
  res.json({
    papers_in_knowledge_base: count || 0,
    rag_enabled: hfConfigured,
    embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
    vector_dimensions: 384,
  });
});
```

In `DashboardHome.tsx`, add a small status chip in the header or below the briefing card:

```tsx
// Show when RAG is enabled
{ragStats?.rag_enabled && (
  <div className="flex items-center gap-2 text-[10px] font-mono text-gray-500">
    <div className="w-1.5 h-1.5 rounded-full bg-[#00C2A8] animate-pulse" />
    Knowledge base: {ragStats.papers_in_knowledge_base.toLocaleString()} papers indexed
  </div>
)}
```

Call `GET /api/rag/stats` on mount (fire-and-forget, don't block the page).

---

## TASK 8 — HELIX: FULL INTELLIGENCE UPGRADE

`HelixMascot.tsx` Helix chat is the most user-facing AI feature. Make it genuinely intelligent.

**In the Helix chat endpoint (`POST /api/ai/copilot/chat` in server.ts):**

Replace the current handler with this upgraded version:

```typescript
app.post('/api/ai/copilot/chat', requireAuth, async (req: any, res) => {
  const { message, persona, activeTab, conversationHistory } = req.body;
  if (!message) return res.status(400).json({ error: 'Message required' });

  const ctx = await buildResearchContext(req.user.id);

  // Build conversation history context (last 6 messages for memory)
  const historyBlock = conversationHistory?.length
    ? `\nRecent conversation:\n${conversationHistory.slice(-6).map((m: any) => `${m.role === 'user' ? 'Student' : 'Helix'}: ${m.content}`).join('\n')}\n`
    : '';

  const personaPrompts: Record<string, string> = {
    default: `You are Helix, a brilliant and warm AI research companion for a student scientist. You are NOT a generic chatbot — you know exactly what this student is working on and you give specific, actionable advice based on their actual research.`,
    statistician: `You are Helix in Statistics mode — an expert statistician helping a student research scientist. You work through calculations step by step, recommend specific tests, and connect statistical concepts to their actual experiment design.`,
    methodologist: `You are Helix in Methods mode — a rigorous experimental design expert. You identify variables, controls, and sources of error. You cite actual experimental standards and flag specific methodological risks in their work.`,
    writing_coach: `You are Helix in Writing mode — a scientific writing coach who helps students write like researchers. You ask Socratic questions, never rewrite for them, and connect writing feedback to the specific papers they've saved.`,
    ideation: `You are Helix in Ideation mode — a creative research mentor who helps students generate novel, testable hypotheses. You build on what they already know and push them toward specific, feasible experiments.`,
  };

  const basePersonaPrompt = personaPrompts[persona] || personaPrompts.default;

  const systemPrompt = `${basePersonaPrompt}

${formatContextForPrompt(ctx)}
${historyBlock}

Current tool: ${activeTab || 'dashboard'}

RULES FOR HELIX:
1. NEVER give a generic answer. Always reference something specific from the student's research profile above.
2. If the student's profile is empty, ask ONE focused question to learn about their research before answering.
3. Keep responses SHORT — max 4 sentences for simple questions. Use bullet points for lists.
4. Use real paper titles from their library when making suggestions.
5. If you're recommending an action in Quanticle (like "add a paper" or "run a simulation"), be specific about HOW to do it in this tool.
6. When the student seems confused, go Socratic: ask "What do you already know about X?" before explaining.
7. You have access to real PubMed evidence (injected below if relevant). Cite PMIDs when making scientific claims.
8. End responses with ONE concrete next action they can take right now.`;

  // Use RAG to retrieve relevant papers for the user's question
  const structured = await callAIWithRAG(
    message,
    message,
    systemPrompt,
    'helix',
    ctx,
    true,  // useStructured
    4      // topK papers
  ) as StructuredAIResponse;

  res.json({ structured, message: structured.summary || '' });
});
```

**In `HelixMascot.tsx`:** Update the message rendering to use `AIResponseRenderer` for all assistant messages that have a `structured` field. The message interface needs:
```typescript
interface Message {
  role: 'user' | 'assistant';
  content: string;
  structured?: StructuredAIResponse;
  persona?: string;
}
```

When a message has `structured`, render `<AIResponseRenderer response={message.structured} onNavigate={onSelectTab} />` instead of markdown. When it doesn't (old messages or fallback), render markdown as before.

---

## VERIFICATION

- [ ] `tsc --noEmit` zero errors
- [ ] SQL comment block in server.ts contains all 5 SQL statements (extension, table, index, function, RLS)
- [ ] `getEmbedding()` function exists — gracefully returns null when HF key not configured
- [ ] `retrieveRelevantPapers()` calls Supabase RPC `match_papers`
- [ ] `callAIWithRAG()` function exists and combines RAG + context + optional structured output
- [ ] Deep research draft step uses `callAIWithRAG`
- [ ] Literature review synthesis step uses `callAIWithRAG`
- [ ] Helix chat endpoint uses `callAIWithRAG` with `useStructured: true`
- [ ] `storePaperEmbedding` is called after PubMed papers are fetched in deep-research and literature-review
- [ ] `storePaperEmbedding` is called after a paper is manually added via `POST /api/papers`
- [ ] All previously-blind AI calls now have `ctx` injected (check peer-review, autopilot, troubleshooting, experimental-design, inventory-safety, writing-suggest, lessons/generate)
- [ ] Peer review, troubleshooting, and experimental design return `{ structured }` in their responses
- [ ] `ExperimentalDesign.tsx` and `PaperManagement.tsx` render `AIResponseRenderer` when structured response available
- [ ] `GET /api/rag/stats` endpoint returns `{ papers_in_knowledge_base, rag_enabled }`
- [ ] Dashboard shows "Knowledge base: N papers indexed" chip when RAG is enabled
- [ ] Helix messages store and render `structured` field with `AIResponseRenderer`

## IMPORTANT NOTE FOR USER

After running this prompt, you need to:
1. Get a free HuggingFace token at huggingface.co/settings/tokens (takes 2 minutes, completely free)
2. Add it to `.env`: `HUGGINGFACE_API_KEY=hf_xxxxxxxxxxxxx`
3. Run the 5 SQL statements in Supabase SQL Editor (they're in the comment block at the top of server.ts)
4. Use Quanticle normally — the knowledge base fills up automatically as you run deep research and add papers

## REPORT
Every file modified. Confirmation that Helix now returns structured responses with `AIResponseRenderer`. Confirmation that at least 3 endpoints now use `callAIWithRAG`. `tsc --noEmit` output.
