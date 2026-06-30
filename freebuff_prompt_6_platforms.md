# Freebuff Prompt — Integrate Feynman, Hermes, Deep Research MCP, Tellurium, AI-Research-Skills

## CONTEXT

The main Quanticle codebase is at the root (`server.ts` + `src/`). Five open-source platforms have been uploaded as reference implementations inside `quanticlee/Quanticle-AI-main/`:

- `feynman-main/` — Production research agent with rigorous 7-step deep research prompts and lit review workflow
- `hermes-agent-main/` — Self-improving agent with memory, skill system, cron scheduling, and multi-platform delivery
- `deep-research-mcp-server-main/` — TypeScript MCP server with Gemini 2.5 Flash, iterative deep research, multi-persona agents
- `tellurium-develop/` — Python SBML-compliant biochemical simulation engine (libroadrunner)
- `AI-Research-SKILLs-main/` — 98 research skills with two-loop autoresearch architecture

**Do NOT copy these codebases wholesale.** Extract their strategies, prompts, and patterns and implement them natively in Quanticle's Express/React stack.

GROUND RULES: `tsc --noEmit` zero errors after every task. Never break existing UI or auth. No mock data.

---

## TASK 1 — UPGRADE DEEP RESEARCH WITH FEYNMAN'S PROMPT ARCHITECTURE

**What Feynman does:** Every research workflow follows: Plan → Scale → Gather → Draft → Cite → Review (verifier) → Deliver, with provenance artifacts. It uses a "researcher + verifier + reviewer" multi-persona pattern.

**Implement in Quanticle's `/api/ai/deep-research` endpoint in `server.ts`:**

Replace the current single-pass deep research with a proper multi-step pipeline using the Feynman pattern. The endpoint already exists — upgrade its internal logic:

```typescript
// New deep research pipeline (replace existing implementation):
// Step 1 — PLAN: AI generates a research plan with key questions + task ledger
// Step 2 — GATHER: Parallel PubMed searches for each key question (real NCBI API)  
// Step 3 — DRAFT: AI synthesizes gathered evidence into a draft (evidence-only, no invention)
// Step 4 — CITE: AI adds inline citations from the PubMed results gathered in Step 2
// Step 5 — VERIFY: Second AI call acting as "verifier" — checks every claim has evidence, flags unsupported ones
// Step 6 — DELIVER: Final structured report with provenance (sources consulted, accepted, rejected)
```

Use this system prompt for the GATHER and DRAFT steps (adapted from Feynman):
```
"You are a rigorous research assistant for a student scientist. Your job is to synthesize 
evidence from the sources provided below — never invent information not present in the sources. 
Every claim must trace to a specific paper. Mark inferences clearly as [INFERRED]. 
If a claim cannot be supported by the provided evidence, omit it entirely."
```

Use this system prompt for the VERIFY step (the "verifier" persona from Feynman):
```
"You are a verification agent. Your only job is to check the draft below against the 
source evidence provided. For each factual claim: (1) find the source that supports it, 
(2) confirm the claim accurately represents that source, (3) flag any claim that is 
unsupported, overstated, or misrepresents the source. Output a JSON array: 
[{ claim, verdict: 'supported'|'unsupported'|'inferred', source_pmid, note }]"
```

The endpoint must stream progress to the client via Server-Sent Events (SSE) or return a structured response with `{ plan, sources, draft, verified_claims, report }`.

Update the response field from `report` to this structured object — but keep `report` as a top-level field for backward compatibility with existing callers.

---

## TASK 2 — UPGRADE LITERATURE REVIEW WITH FEYNMAN'S LIT WORKFLOW

**What Feynman does:** Literature review = scope → researcher subagents → synthesize (consensus/disagreements/open questions) → verifier → reviewer → deliver with provenance.

**Add a new endpoint to `server.ts`:**

```
POST /api/ai/literature-review
Auth: requireAuth
Body: { topic: string, pico_json?: object }
```

Pipeline:
1. **Plan** — AI generates: key questions (5), databases to search, expected themes
2. **Search** — For each key question: run PubMed esearch + efetch (real API). Collect up to 5 papers per question. Deduplicate by PMID.
3. **Synthesize** — AI writes structured lit review from real abstracts:
   - Consensus findings
   - Areas of disagreement  
   - Open questions / research gaps
   - Quality assessment of evidence base
4. **Verify** — Second AI call checks every consensus claim against the abstracts
5. **Return** structured output: `{ plan, papers_searched, papers_included, synthesis, gaps, provenance }`

New frontend component: `src/components/LiteratureReview.tsx`
- Input: topic + optional PICO from SystematicAssistant
- Shows each pipeline step as it completes (plan → searching → synthesizing → verifying)
- Final output: structured review with expandable sections
- "Export as DOCX" button (call existing export logic)
- Wire into sidebar nav as "Literature Review" tool

---

## TASK 3 — PEER REVIEW SIMULATOR (from Feynman's `review` prompt)

**What Feynman does:** Takes a paper/artifact and simulates peer review with: Summary Assessment, Strengths, Critical Issues, Major Issues, Minor Issues, Reproducibility, Inline Annotations, Recommendation.

**Add endpoint:**
```
POST /api/ai/peer-review
Auth: requireAuth  
Body: { paperText: string, title?: string }
```

System prompt (adapted from Feynman):
```
"You are simulating AI research peer review. Review the paper excerpt below with these criteria:
(1) Novelty — is the question new?
(2) Empirical rigor — are the methods sound?
(3) Claims validity — do conclusions follow from results?
(4) Reproducibility — could this be replicated?
(5) Writing quality — is it clear and well-structured?

Output exactly this JSON:
{
  summary_assessment: string,
  strengths: string[],
  critical_issues: [{ issue, severity: 'fatal'|'major'|'minor', suggestion }],
  reproducibility: string,
  recommendation: 'accept'|'major_revision'|'minor_revision'|'reject',
  revision_plan: string[]
}"
```

Add "Peer Review" button to `PaperManagement.tsx` — appears alongside "Summarize". Opens a panel showing the structured review with color-coded severity badges (red=fatal, amber=major, green=minor).

---

## TASK 4 — UPGRADE SIMULATION WITH TELLURIUM STRATEGY

**What Tellurium does:** SBML-compliant biochemical simulation using Antimony model description language + libroadrunner ODE solver. Models are described as text strings, not hardcoded equations.

**Do NOT install Tellurium** (Python dependency, too heavy). Instead, implement its Antimony model description concept in JavaScript:

In `src/components/SimulationModels.tsx`, add a **"Custom Model" tab** (4th tab alongside SIR/Michaelis-Menten/Hill):

```typescript
// Custom model builder — user describes their model in plain text
// AI converts it to a system of ODEs
// Quanticle solves with RK4 (already implemented)
// Renders with Recharts
```

New endpoint:
```
POST /api/ai/simulation/build-model
Auth: requireAuth
Body: { description: string }  
// e.g. "A predator-prey model where wolves eat rabbits"
```

System prompt:
```
"Convert this biological system description into a system of ODEs for simulation.
Return JSON: {
  variables: [{ name, initial_value, unit, description }],
  parameters: [{ name, value, unit, description }],
  equations: [{ variable, equation, explanation }],
  model_name: string,
  biological_context: string
}
The equations must use only the variables and parameters defined above.
Keep it simple enough for a student to understand — no more than 4 variables."
```

Client-side: render the ODE system as LaTeX (KaTeX), let user edit initial values and parameters, then run RK4 solver locally and plot results. Add "Explain this model" button that triggers the existing `/api/ai/simulation/analyse` endpoint.

---

## TASK 5 — TWO-LOOP AUTORESEARCH (from AI-Research-Skills)

**What it does:** Inner loop = fast experiment iterations with measurable outcomes. Outer loop = synthesize patterns, find the story, update direction.

**For Quanticle students**, this maps to: Inner loop = run a simulation/analysis iteration. Outer loop = synthesize what was learned across sessions.

Add a new "Research Autopilot" feature to `DashboardHome.tsx`:

When the user has an active project with at least 3 experiment logs AND at least 3 papers:

Show a card: **"Research Autopilot"** with a "Run synthesis" button.

New endpoint:
```
POST /api/ai/autopilot/synthesize
Auth: requireAuth
Body: { project_id: string }
```

Pipeline:
1. Fetch project's experiment logs from Supabase
2. Fetch project's papers from Supabase  
3. **Inner loop summary** — AI analyzes the experiment logs: what was tried, what was measured, what worked
4. **Outer loop synthesis** — AI finds patterns across logs + papers: what story is emerging, what hypothesis is being supported or refuted
5. **Next step recommendation** — AI suggests the single most valuable next experiment
6. **Gap identification** — AI identifies what evidence is missing to publish

Return: `{ inner_loop_summary, outer_loop_synthesis, next_experiment, evidence_gaps, readiness_score }` (readiness score 0-100: how close to publication-ready)

Display in a clean "Autopilot Report" modal with sections for each field. Save to Supabase `gap_sessions` table (reuse existing table).

---

## TASK 6 — MEMORY SYSTEM (from Hermes)

**What Hermes does:** Cross-session memory — agent creates skills from experience, nudges itself to persist knowledge, FTS5 session search with LLM summarization for cross-session recall.

**For Quanticle**, implement a research memory system:

New Supabase table (add via supabaseAdmin in server.ts, no migration needed — just add endpoints):
```sql
-- Run in Supabase SQL Editor:
create table if not exists research_memory (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null,
  memory_type text not null check (memory_type in ('insight', 'method', 'result', 'connection')),
  content text not null,
  source_tool text,
  source_id text,
  tags text[] default '{}',
  created_at timestamptz default now()
);
alter table research_memory enable row level security;
create policy "Users own their memory" on research_memory for all using (auth.uid() = user_id);
```

New endpoints:
```
POST /api/memory — save a memory (called automatically by AI features)
GET /api/memory — fetch user's memories (paginated, searchable)
GET /api/memory/search?q=... — semantic search across memories
```

**Auto-capture memories** — after key AI responses, automatically extract and save insights:
- After GAP search: save each research question as an `insight` memory
- After PDF summarization: save key findings as `result` memories
- After protocol generation: save the protocol type + key steps as `method` memory
- After meta-analysis: save the pooled effect + interpretation as `result` memory

**Memory panel** — Add a small "Research Memory" section to `DashboardHome.tsx`:
- Shows last 5 memories as chips (color-coded by type: teal=insight, brass=method, purple=result, green=connection)
- Search box to find past insights
- "All memories" link that opens a full-page memory browser

**Helix integration** — When `HelixMascot.tsx` generates a response, after the response completes, call `/api/ai/memory/extract` to auto-extract any insights and save them. The next time the user asks Helix a related question, prepend relevant memories to the system prompt.

---

## TASK 7 — DEEP RESEARCH MCP PATTERNS: CHUNKED PDF SUMMARIZATION

**What the Deep Research MCP does:** Semantic/recursive splitting — token-aware chunking for robust summarization of large documents. Batching + LRU caching across prompts. Multi-persona pipeline.

**Upgrade `src/utils/pdfExtractor.ts` and `PaperManagement.tsx`:**

When a PDF has >8000 characters of extracted text (currently it sends everything to AI in one call):

1. **Chunk** the text into 4000-char windows with 500-char overlap (same pattern as Feynman/Deep Research MCP)
2. **Summarize each chunk** with a focused extraction prompt: "Extract: (1) key claims, (2) methods, (3) results, (4) limitations from this excerpt"  
3. **Aggregate** chunk summaries with a final synthesis call: "Synthesize these chunk summaries into a coherent 6-section paper summary: background, objectives, methods, key_results, limitations, conclusions"
4. **Cache** the result in Supabase `papers.summary_json` (already implemented — just make sure it's saved after chunked summarization)

Add a progress indicator to `PaperManagement.tsx` showing which chunk is being processed: "Analyzing section 2 of 5..."

---

## TASK 8 — SCHEDULED RESEARCH BRIEFINGS (from Hermes cron)

**What Hermes does:** `hermes cron create "0 9 * * *" "Generate my morning research briefing" --deliver telegram`

**Add scheduling to Quanticle's daily briefing:**

New endpoint:
```
POST /api/briefing/schedule
Auth: requireAuth
Body: { enabled: boolean, time: string }  // time = "08:00" in user's timezone
```

Store schedule preference in Supabase `profiles` table (add `briefing_schedule` jsonb column):
```typescript
// Add to profile update logic:
await supabaseAdmin.from('profiles').update({ 
  briefing_schedule: { enabled, time } 
}).eq('id', req.user.id);
```

In `DashboardHome.tsx`, add a small schedule toggle to the "Today's Briefing" card:
- Clock icon + "Schedule daily" toggle
- Time picker (8am default)
- When enabled: show "Briefing scheduled for 8:00 AM daily ✓"

Note: actual cron execution requires a background service (Supabase Edge Functions or a cron job). Add a comment in the code: `// TODO: wire to Supabase Edge Function for actual delivery`.

For now, implement the UI + preference storage. When the user opens the app at the scheduled time, auto-generate the briefing without requiring them to click "Refresh".

---

## TASK 9 — AUTORESEARCH SKILL CATEGORIES IN HELIX (from AI-Research-Skills)

**What AI-Research-Skills does:** 98 skills in 23 categories: model architecture, fine-tuning, RAG, evaluation, paper writing, ideation, safety, etc.

**Map the most relevant research skill categories to Helix personas:**

In `src/components/HelixMascot.tsx`, add 4 new persona options to the existing persona selector:

```typescript
// Add to existing personas array:
{ id: 'statistician', name: 'Statistician', description: 'Expert in research design and statistics', icon: '📊' },
{ id: 'methodologist', name: 'Methodologist', description: 'Protocol design and experimental methods', icon: '🔬' },
{ id: 'writing_coach', name: 'Writing Coach', description: 'Scientific writing and paper structure', icon: '✍️' },
{ id: 'ideation', name: 'Idea Generator', description: 'Research ideation and hypothesis generation', icon: '💡' },
```

Each persona gets a system prompt adapted from the AI-Research-Skills ideation and paper-writing skills:

**Ideation persona** (from `21-research-ideation` skill):
```
"You help student researchers generate novel, testable hypotheses. When a student describes 
their field, ask: (1) What is already known? (2) What would be surprising to find? 
(3) What experiment could test this in a student lab? Guide them from vague curiosity 
to a specific, feasible research question. Draw on the student's existing papers and 
project context when available."
```

**Writing Coach persona** (from `20-ml-paper-writing` skill):
```
"You are a scientific writing coach for student researchers. Help them write clearly and 
precisely. For any text they share: identify passive voice that obscures agency, flag 
claims not supported by cited evidence, suggest where a figure would communicate better 
than words, and check that the abstract follows: Background → Gap → What we did → 
Main finding → Significance. Never rewrite their text wholesale — ask questions that 
help them improve it themselves."
```

---

## VERIFICATION

After all tasks:
- [ ] `tsc --noEmit` zero errors
- [ ] Deep research endpoint returns `{ plan, sources, draft, verified_claims, report }` 
- [ ] Literature review component appears in sidebar and loads
- [ ] Peer Review button appears on papers with summaries
- [ ] Simulation has "Custom Model" tab that accepts a description
- [ ] Autopilot synthesis runs when project has 3+ logs and 3+ papers
- [ ] Memories are auto-saved after GAP search and PDF summarization
- [ ] Chunked PDF summarization shows progress for papers >8000 chars
- [ ] Briefing schedule toggle saves to Supabase profile
- [ ] Helix has 4 new persona options with correct system prompts

## REPORT

1. Every file created and modified
2. Which Feynman/Hermes/Tellurium/AI-Skills patterns were implemented vs. deferred
3. `tsc --noEmit` confirmation
4. Any blockers encountered
