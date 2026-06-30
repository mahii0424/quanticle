# Freebuff Prompt — Literature-Verified AI + Duolingo UI (Production-Ready)

## CONTEXT

Stack: React/Vite frontend + Express TypeScript backend (`server.ts`).
All API calls use relative URLs (`/api/...`) via `apiFetch` — already works on any deployment.
All state must live in **Supabase only** — zero `localStorage` for user data (it breaks on other computers/browsers). `localStorage` is only acceptable for UI preferences (sidebar collapse, theme).
The RAG system, `callAIWithRAG`, `buildResearchContext`, `callAIStructured`, and `AIResponseRenderer` are already implemented from previous sessions. Build on top of them.

## ABSOLUTE REQUIREMENTS

- `tsc --noEmit` zero errors after every task
- Every AI response must cite real PMIDs — this is Quanticle's core identity
- All user progress (XP, streak, goals, activity) stored in Supabase `profiles` + new tables
- All API calls use relative URLs — never hardcode `localhost`
- Mobile-responsive — every new component uses Tailwind, tested at 375px width
- No breaking existing functionality

---

## DATABASE MIGRATIONS (Run in Supabase SQL Editor FIRST)

Add this SQL comment block at the top of `server.ts` near the other SQL comments. These must be run once in the Supabase dashboard before the app will work:

```sql
-- MIGRATION: Quanticle Prompt 9
-- Run ALL of these in Supabase SQL Editor before deploying

-- 1. Add gamification columns to profiles
alter table profiles add column if not exists xp integer default 0;
alter table profiles add column if not exists level integer default 1;
alter table profiles add column if not exists streak_days integer default 0;
alter table profiles add column if not exists last_activity_date date;
alter table profiles add column if not exists scientist_type text; -- 'molecular'|'biochem'|'computational'|'ecology'
alter table profiles add column if not exists experience_level text; -- 'highschool'|'undergrad'|'grad'
alter table profiles add column if not exists research_goals text[]; -- array of goal strings
alter table profiles add column if not exists onboarding_step integer default 0;

-- 2. Daily goals table (tracks per-user, per-day completion)
create table if not exists daily_goals (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null default current_date,
  goals_completed text[] default '{}', -- e.g. ['paper', 'log', 'helix']
  xp_awarded integer default 0,
  created_at timestamptz default now(),
  unique(user_id, date)
);
alter table daily_goals enable row level security;
create policy "Users own their daily goals" on daily_goals for all using (auth.uid() = user_id);

-- 3. Activity log (source of truth for heatmap — every meaningful action)
create table if not exists activity_log (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null, -- 'add_paper', 'add_log', 'deep_research', 'protocol', etc.
  xp_earned integer default 0,
  metadata jsonb default '{}',
  created_at timestamptz default now()
);
alter table activity_log enable row level security;
create policy "Users own their activity" on activity_log for all using (auth.uid() = user_id);
create index if not exists activity_log_user_date on activity_log(user_id, created_at);

-- 4. Citation cache (avoid re-fetching PubMed for same paper)
alter table papers add column if not exists citation_context_json jsonb;
alter table papers add column if not exists citation_context_updated_at timestamptz;

-- 5. Manuscripts table
create table if not exists manuscripts (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  title text,
  content text not null,
  citations jsonb default '[]',
  word_count integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table manuscripts enable row level security;
create policy "Users own their manuscripts" on manuscripts for all using (auth.uid() = user_id);
```

---

## TASK 1 — CITATION VERIFICATION: THE CORE IDENTITY (server.ts)

Quanticle's entire brand is "AI grounded in real science." Every single AI response must cite literature.

### 1A. CITATION_REQUIREMENT constant

Add at the top of `server.ts` after imports:

```typescript
const CITATION_REQUIREMENT = `
CITATION REQUIREMENTS — NON-NEGOTIABLE:
1. Every factual scientific claim MUST end with [PMID:XXXXXXX] in brackets. Use the PMIDs from the "RETRIEVED SCIENTIFIC EVIDENCE" section above when they support the claim.
2. If no retrieved paper covers a claim but it is established consensus, write [Consensus] and name the consensus (e.g., "as established in standard molecular biology [Consensus]").
3. If a claim is your inference or extrapolation, write [Inferred — verify with literature].
4. NEVER fabricate a PMID. If you cannot cite a claim, say "I cannot verify this with the available evidence."
5. End EVERY response with a "## Sources" section that lists each cited PMID on its own line:
   - [PMID:12345678] — "Paper Title Here" (Author et al., Year)
6. If fewer than 2 PMIDs are cited in a response, you have not tried hard enough. Use the retrieved papers.
EXAMPLE INLINE CITATION: "CRISPR-Cas9 achieves 70-80% editing efficiency in HEK293T cells when using optimized guide RNA concentrations [PMID:28931002]."
`;
```

### 1B. Inject into EVERY AI call path

In `callAI()` — find where `systemPrompt` is first used to build the messages array and append `CITATION_REQUIREMENT` to it:
```typescript
const augmentedSystem = `${systemPrompt}\n\n${CITATION_REQUIREMENT}`;
// Use augmentedSystem instead of systemPrompt when building messages
```

In `callAIWithRAG()` — the final line of `augmentedSystemPrompt` construction already appends strings. Add `CITATION_REQUIREMENT` as the very last item.

In `callAIStructured()` — same pattern, append to the system prompt before calling.

This guarantees 100% coverage regardless of which call path is used.

### 1C. Citation utilities

Add these functions after `formatRetrievedPapersForPrompt`:

```typescript
// Extract all [PMID:XXXXXXX] from AI text
function extractCitations(text: string): string[] {
  const matches = text.match(/\[PMID:(\d+)\]/g) || [];
  const pmids = matches.map(m => m.replace('[PMID:', '').replace(']', ''));
  return [...new Set(pmids)];
}

// Fetch real metadata for extracted PMIDs from PubMed
// Has a 3-second timeout — if PubMed is slow, returns PMIDs without metadata
// Never blocks the response
async function enrichCitations(pmids: string[]): Promise<Array<{
  pmid: string; title: string; authors: string; year: number; url: string;
}>> {
  if (!pmids.length) return [];
  const ids = pmids.slice(0, 10).join(',');
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const url = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids}&retmode=json${process.env.PUBMED_API_KEY ? `&api_key=${process.env.PUBMED_API_KEY}` : ''}`;
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    const data = await resp.json() as any;
    return pmids.map(pmid => {
      const doc = data.result?.[pmid];
      if (!doc) return { pmid, title: `PMID ${pmid}`, authors: '', year: 0, url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` };
      return {
        pmid,
        title: doc.title || `PMID ${pmid}`,
        authors: doc.authors?.[0]?.name ? `${doc.authors[0].name} et al.` : '',
        year: parseInt(doc.pubdate) || 0,
        url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      };
    });
  } catch {
    // Timeout or network error — return bare PMIDs, never crash
    return pmids.map(pmid => ({ pmid, title: `PMID ${pmid}`, authors: '', year: 0, url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` }));
  }
}
```

### 1D. Add `citations` field to all major endpoint responses

For each of these endpoints, after the AI call completes, extract and enrich citations and add them to the response. Run `enrichCitations` in parallel with any other post-processing (do NOT await it before sending response if the endpoint streams — fire and forget). For non-streaming endpoints, await it:

Endpoints to update (add `const pmids = extractCitations(text); const citations = await enrichCitations(pmids);` then include `citations` in `res.json(...)`):
- `POST /api/ai/deep-research` (the final `report` field)
- `POST /api/ai/literature-review`
- `POST /api/ai/peer-review`
- `POST /api/protocols` / protocol generation endpoint
- `POST /api/ai/troubleshooting`
- `POST /api/ai/experimental-design`
- `POST /api/ai/daily-briefing`
- `POST /api/ai/copilot/chat` (Helix)
- `POST /api/ai/autopilot/synthesize`

---

## TASK 2 — CitationStrip COMPONENT (src/components/CitationStrip.tsx)

Create this new file. It renders a list of enriched citations at the bottom of any AI output.

```tsx
import { ExternalLink } from 'lucide-react';

interface Citation {
  pmid: string;
  title: string;
  authors: string;
  year: number;
  url: string;
}

interface Props {
  citations: Citation[];
  compact?: boolean; // compact mode for Helix chat
}

export default function CitationStrip({ citations, compact = false }: Props) {
  if (!citations?.length) return null;

  return (
    <div className={`border-t border-[#2a3050] ${compact ? 'mt-2 pt-2' : 'mt-4 pt-3'}`}>
      <p className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-1.5">
        📚 Sources ({citations.length})
      </p>
      <div className="flex flex-col gap-1">
        {citations.map((c) => (
          <a
            key={c.pmid}
            href={c.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-start gap-2 text-xs text-gray-400 hover:text-[#00C2A8] transition-colors"
          >
            <span className="font-mono bg-[#00C2A8]/15 text-[#00C2A8] text-[10px] px-1.5 py-0.5 rounded shrink-0 mt-0.5">
              PMID:{c.pmid}
            </span>
            <span className="leading-snug group-hover:underline line-clamp-2">
              {c.title}
              {c.authors && <span className="text-gray-500"> · {c.authors}</span>}
              {c.year > 0 && <span className="text-gray-600"> · {c.year}</span>}
            </span>
            <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity ml-auto" />
          </a>
        ))}
      </div>
    </div>
  );
}
```

Also update `AIResponseRenderer.tsx`:
- Add `citations?: Citation[]` to the `StructuredAIResponse` interface
- Render `<CitationStrip citations={response.citations} />` at the very bottom of the renderer
- Parse inline `[PMID:XXXXXXX]` in text blocks and replace with:
  ```tsx
  <a href={`https://pubmed.ncbi.nlm.nih.gov/${pmid}/`} target="_blank"
     className="inline-flex items-center gap-0.5 bg-[#00C2A8]/15 text-[#00C2A8] text-[10px] font-mono px-1 py-0.5 rounded hover:bg-[#00C2A8]/30 transition-colors mx-0.5">
    PMID:{pmid} ↗
  </a>
  ```
  Use a regex replace on the text block content before rendering markdown.

Wire `<CitationStrip citations={response?.citations} />` into:
- `DashboardHome.tsx` — below briefing text
- `ProtocolGenerator.tsx` — below generated protocol
- `LiteratureReview.tsx` — below synthesis output
- `TroubleshootingMaterials.tsx` — below AI response
- `ExperimentalDesign.tsx` — below AI response
- `PaperManagement.tsx` — below peer review panel
- `HelixMascot.tsx` — below each assistant message (use `compact={true}`)

---

## TASK 3 — SMART CITATION BADGES — Free Scite.ai Clone (server.ts + PaperManagement.tsx)

### 3A. Endpoint (server.ts):

```
POST /api/papers/:pmid/citation-context
Auth: requireAuth
```

This is triggered ONLY when the user clicks a "Check Citations" button — never auto-loads.

Logic:
```typescript
app.post('/api/papers/:pmid/citation-context', requireAuth, async (req: any, res) => {
  const { pmid } = req.params;
  
  // Check cache first — only re-fetch if older than 7 days
  const { data: paper } = await supabaseAdmin
    .from('papers')
    .select('citation_context_json, citation_context_updated_at, title')
    .eq('pmid', pmid)
    .eq('user_id', req.user.id)
    .single();
  
  const cacheAge = paper?.citation_context_updated_at
    ? Date.now() - new Date(paper.citation_context_updated_at).getTime()
    : Infinity;
  
  if (paper?.citation_context_json && cacheAge < 7 * 24 * 60 * 60 * 1000) {
    return res.json(paper.citation_context_json);
  }
  
  // 1. Fetch citing papers from PubMed elink
  const elinkUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/elink.fcgi?dbfrom=pubmed&linkname=pubmed_pubmed_citedin&id=${pmid}&retmode=json${process.env.PUBMED_API_KEY ? `&api_key=${process.env.PUBMED_API_KEY}` : ''}`;
  const elinkResp = await fetch(elinkUrl);
  const elinkData = await elinkResp.json() as any;
  const citingIds: string[] = elinkData?.linksets?.[0]?.linksetdbs?.[0]?.links?.slice(0, 8) || [];
  
  if (!citingIds.length) {
    const result = { supporting: 0, contradicting: 0, mentioning: 0, details: [], checked_at: new Date().toISOString() };
    await supabaseAdmin.from('papers').update({ citation_context_json: result, citation_context_updated_at: new Date().toISOString() }).eq('pmid', pmid).eq('user_id', req.user.id);
    return res.json(result);
  }
  
  // 2. Fetch abstracts of citing papers
  const efetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${citingIds.join(',')}&rettype=abstract&retmode=json${process.env.PUBMED_API_KEY ? `&api_key=${process.env.PUBMED_API_KEY}` : ''}`;
  const efetchResp = await fetch(efetchUrl);
  const efetchText = await efetchResp.text();
  
  // 3. AI classifies each citing paper's stance
  const classifyPrompt = `The original paper is titled: "${paper?.title || `PMID:${pmid}`}"

Below are abstracts of papers that cite it. For each one, classify whether it SUPPORTS, CONTRADICTS, or just MENTIONS the original paper's findings. Be strict: only mark SUPPORTS if the citing paper provides confirmatory evidence, only mark CONTRADICTS if it presents conflicting data.

Abstracts:
${efetchText.slice(0, 4000)}

Return ONLY a JSON array (no explanation):
[{ "pmid": "string", "stance": "support"|"contradict"|"mention", "quote": "one sentence from the abstract that justifies your classification" }]`;

  const classification = await callAI(classifyPrompt, 'You are a scientific literature analyst. Return only valid JSON.', 'citation-classifier');
  
  let details: Array<{pmid: string; stance: string; quote: string}> = [];
  try {
    const jsonMatch = (classification as string).match(/\[[\s\S]*\]/);
    if (jsonMatch) details = JSON.parse(jsonMatch[0]);
  } catch { details = []; }
  
  const result = {
    supporting: details.filter(d => d.stance === 'support').length,
    contradicting: details.filter(d => d.stance === 'contradict').length,
    mentioning: details.filter(d => d.stance === 'mention').length,
    details,
    checked_at: new Date().toISOString(),
  };
  
  // Cache in Supabase
  await supabaseAdmin.from('papers').update({
    citation_context_json: result,
    citation_context_updated_at: new Date().toISOString()
  }).eq('pmid', pmid).eq('user_id', req.user.id);
  
  res.json(result);
});
```

### 3B. PaperManagement.tsx UI

On each paper card, show cached citation context if it exists (comes from the papers list fetch — add `citation_context_json` to the `SELECT *` query in `GET /api/papers`):

```tsx
{paper.citation_context_json && (
  <div className="flex flex-wrap items-center gap-1.5 mt-2">
    {paper.citation_context_json.supporting > 0 && (
      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-900/40 border border-emerald-700/50 text-emerald-400">
        ✓ {paper.citation_context_json.supporting} supporting
      </span>
    )}
    {paper.citation_context_json.contradicting > 0 && (
      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-red-900/40 border border-red-700/50 text-red-400">
        ✗ {paper.citation_context_json.contradicting} contradicting
      </span>
    )}
    <span className="text-[10px] text-gray-500">
      {paper.citation_context_json.mentioning} mentioning
    </span>
    <span className="text-[10px] text-gray-600">
      · checked {new Date(paper.citation_context_json.checked_at).toLocaleDateString()}
    </span>
  </div>
)}

{/* Check Citations button — only visible when no cached data or user wants refresh */}
<button
  onClick={() => handleCheckCitations(paper.pmid)}
  disabled={checkingCitations === paper.pmid}
  className="mt-2 text-[11px] text-[#00C2A8] hover:underline disabled:opacity-50"
>
  {checkingCitations === paper.pmid ? 'Checking...' : paper.citation_context_json ? 'Refresh citations' : 'Check how this paper is cited →'}
</button>
```

---

## TASK 4 — MANUSCRIPT GENERATOR (server.ts + src/components/ManuscriptGenerator.tsx)

### 4A. Endpoint (server.ts):

```
POST /api/ai/manuscript/generate
Auth: requireAuth
Body: { project_id: string }
```

```typescript
app.post('/api/ai/manuscript/generate', requireAuth, async (req: any, res) => {
  const { project_id } = req.body;
  
  // Guard: need minimum data to generate a real manuscript
  const [logsRes, papersRes, protocolsRes, projectRes] = await Promise.all([
    supabaseAdmin.from('experiment_logs').select('*').eq('project_id', project_id).eq('user_id', req.user.id).order('created_at', { ascending: true }),
    supabaseAdmin.from('papers').select('title, year, authors, summary, abstract').eq('user_id', req.user.id).limit(20),
    supabaseAdmin.from('protocols').select('title, content').eq('user_id', req.user.id).limit(5),
    supabaseAdmin.from('projects').select('*').eq('id', project_id).eq('user_id', req.user.id).single(),
  ]);
  
  const logs = logsRes.data || [];
  const papers = papersRes.data || [];
  
  if (logs.length < 2) {
    return res.status(400).json({
      error: 'Need more research data to generate a manuscript.',
      missing: { logs_needed: Math.max(0, 2 - logs.length), papers_count: papers.length },
      message: `You have ${logs.length} experiment log${logs.length === 1 ? '' : 's'}. Add at least ${Math.max(0, 2 - logs.length)} more to generate a manuscript.`
    });
  }
  
  const project = projectRes.data;
  const ctx = await buildResearchContext(req.user.id);
  
  const manuscriptPrompt = `You are helping a student researcher draft their first scientific manuscript. Based ONLY on the data provided below, write a complete, publication-style manuscript. Do not invent data, results, or findings that are not present in the experiment logs.

## Project Information
Title: ${project?.title || 'Research Project'}
Description/Hypothesis: ${project?.description || 'Not specified'}

## Experiment Logs (chronological — these ARE their results and methods)
${logs.map((l: any, i: number) => `[Log ${i+1} — ${new Date(l.created_at).toLocaleDateString()}]\n${l.content}`).join('\n\n---\n\n')}

## Papers They Have Read (use for Introduction + Discussion citations)
${papers.map((p: any) => `- "${p.title}" (${p.authors || 'Unknown'}, ${p.year || 'n.d.'}) — ${(p.summary || p.abstract || '').slice(0, 150)}...`).join('\n')}

## Protocols Used
${(protocolsRes.data || []).map((p: any) => `- ${p.title}`).join('\n') || 'None recorded'}

---

Write the manuscript in this exact structure:

# [TITLE — specific, under 15 words, reflects what was actually done]

## Abstract (200-250 words)
Background (1-2 sentences). Objective (1 sentence). Methods (2 sentences from logs). Results (2 sentences — actual findings from logs only). Conclusion (1 sentence).

## Introduction (350-400 words)
Background on the topic, citing saved papers with [PMID:XXXXXXX]. State the research gap. State what this study aimed to investigate. Do NOT introduce results here.

## Methods (300-350 words)
Written in past tense. Extracted from experiment logs. Include materials, procedures, measurements. Specific enough to reproduce. Mark anything unclear with [STUDENT: clarify X].

## Results (250-300 words)
Describe findings from the experiment logs using specific numbers and observations. No interpretation. Past tense. If the logs mention numbers, include them. Mark missing data with [STUDENT: add measurement here].

## Discussion (350-400 words)
Interpret the results in light of the cited papers [PMID:XXXXXXX]. Compare findings to existing literature. State limitations honestly. Suggest 2-3 specific future experiments.

## References
List all cited PMIDs:
1. [PMID:XXXXXXX] — "Title" (Author et al., Year)

IMPORTANT: Only cite PMIDs from papers actually listed above. Never fabricate citations.`;

  const manuscript = await callAIWithRAG(
    project?.title || project?.description || 'scientific research',
    manuscriptPrompt,
    `You are a scientific writing expert. Write only from the data provided. Never fabricate results.`,
    'manuscript-generator',
    ctx,
    false,
    8
  ) as string;
  
  const pmids = extractCitations(manuscript);
  const citations = await enrichCitations(pmids);
  const wordCount = manuscript.split(/\s+/).length;
  
  // Save to Supabase manuscripts table
  const { data: saved } = await supabaseAdmin.from('manuscripts').insert({
    user_id: req.user.id,
    project_id,
    title: project?.title,
    content: manuscript,
    citations,
    word_count: wordCount,
  }).select().single();
  
  // Award XP (fire and forget)
  awardXP(req.user.id, 'generate_manuscript', 100).catch(console.warn);
  
  res.json({ manuscript, citations, word_count: wordCount, id: saved?.id });
});
```

### 4B. ManuscriptGenerator.tsx (new component)

- Header: "📄 Draft My Paper" with subtext "AI writes your manuscript from your experiment logs and papers"
- Empty state when insufficient data: show a checklist card — "To generate your manuscript you need: ✓ Active project (link to create one) · ✓ At least 2 experiment logs · ✓ At least 1 saved paper"
- Loading state: animated stepper showing "Reading your experiment logs..." → "Searching literature..." → "Writing Introduction..." → "Finalizing..." (each step fades in with a 2s delay between them — purely visual, real completion triggers all steps)
- Output: render the manuscript as formatted markdown in a scrollable div with a teal left border accent
- Right sidebar (hidden on mobile, collapsible on tablet):
  - Word count badge
  - Citation count
  - "📋 Copy markdown" button
  - "⬇ Download DOCX" button (POST to `/api/export/docx` with the markdown content if that endpoint exists, otherwise just copy to clipboard with instructions)
- `[STUDENT: ...]` markers render as amber highlighted `<mark>` elements with a pencil icon so students know where to fill in manually
- `<CitationStrip citations={citations} />` at the bottom
- Add "My Manuscripts" tab to the SYNTHESIZE phase group in App.tsx sidebar. Icon: `ScrollText`. Tab id: `manuscript`

---

## TASK 5 — XP + STREAK SYSTEM (server.ts — Supabase only, no localStorage)

### 5A. awardXP helper function (server.ts)

Add this function after `buildResearchContext`. This is the single source of truth for all XP:

```typescript
const XP_TABLE: Record<string, number> = {
  add_paper: 15,
  summarize_paper: 25,
  add_experiment_log: 20,
  deep_research: 50,
  literature_review: 40,
  generate_protocol: 30,
  peer_review: 35,
  generate_manuscript: 100,
  daily_briefing: 10,
  helix_chat: 5,
  streak_bonus_weekly: 50,
  complete_daily_goals: 30,
  onboarding_complete: 100,
};

async function awardXP(userId: string, action: string, customAmount?: number): Promise<{
  xp_gained: number; new_total: number; new_level: number; leveled_up: boolean; streak_days: number; streak_broken: boolean;
}> {
  const xpGain = customAmount ?? XP_TABLE[action] ?? 5;
  
  // Level formula: level = floor(sqrt(xp / 100)) + 1
  // Lv1=0xp, Lv2=100xp, Lv5=1600xp, Lv10=8100xp
  const calcLevel = (xp: number) => Math.floor(Math.sqrt(xp / 100)) + 1;
  
  // Fetch current profile
  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('xp, level, streak_days, last_activity_date')
    .eq('id', userId)
    .single();
  
  const currentXp = profile?.xp || 0;
  const currentLevel = profile?.level || 1;
  const newXp = currentXp + xpGain;
  const newLevel = calcLevel(newXp);
  const leveledUp = newLevel > currentLevel;
  
  // Streak logic
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const lastDate = profile?.last_activity_date;
  let newStreak = profile?.streak_days || 0;
  let streakBroken = false;
  let bonusXp = 0;
  
  if (lastDate === today) {
    // Already active today — no streak change
  } else if (lastDate === yesterday) {
    newStreak += 1;
    // Weekly streak bonus
    if (newStreak % 7 === 0) bonusXp = XP_TABLE['streak_bonus_weekly'];
  } else if (lastDate) {
    // Streak broken
    newStreak = 1;
    streakBroken = true;
  } else {
    newStreak = 1; // First ever activity
  }
  
  const finalXp = newXp + bonusXp;
  const finalLevel = calcLevel(finalXp);
  
  // Update profile
  await supabaseAdmin.from('profiles').update({
    xp: finalXp,
    level: finalLevel,
    streak_days: newStreak,
    last_activity_date: today,
  }).eq('id', userId);
  
  // Log to activity_log table (source of truth for heatmap)
  await supabaseAdmin.from('activity_log').insert({
    user_id: userId,
    action,
    xp_earned: xpGain + bonusXp,
    metadata: { level_before: currentLevel, level_after: finalLevel, leveled_up },
  });
  
  return {
    xp_gained: xpGain + bonusXp,
    new_total: finalXp,
    new_level: finalLevel,
    leveled_up,
    streak_days: newStreak,
    streak_broken: streakBroken,
  };
}
```

### 5B. Wire awardXP into existing endpoints (fire-and-forget)

Add `awardXP(req.user.id, 'ACTION').catch(console.warn);` to these endpoints right before `res.json(...)`:
- `POST /api/papers` → `'add_paper'`
- `POST /api/projects/:id/logs` → `'add_experiment_log'`
- `POST /api/ai/deep-research` (on success) → `'deep_research'`
- `POST /api/ai/literature-review` → `'literature_review'`
- `POST /api/protocols` → `'generate_protocol'`
- `POST /api/ai/peer-review` → `'peer_review'`
- `POST /api/ai/daily-briefing` → `'daily_briefing'`
- `POST /api/ai/copilot/chat` → `'helix_chat'`

### 5C. XP endpoint (for frontend to fetch result after an action)

The `awardXP` function is internal. Add a POST endpoint so frontend can trigger it and get results:

```
POST /api/xp/award
Auth: requireAuth
Body: { action: string }
Returns: { xp_gained, new_total, new_level, leveled_up, streak_days, streak_broken }
```

Frontend fires this via custom DOM event to keep components decoupled:

In `App.tsx`:
```typescript
// Global XP event system — any component fires this, App.tsx handles it
useEffect(() => {
  const handler = async (e: CustomEvent) => {
    const { action } = e.detail;
    const result = await apiFetch('/api/xp/award', {
      method: 'POST',
      body: JSON.stringify({ action }),
    }, accessToken);
    if (result.ok) {
      const data = await result.json();
      setXpToast(data);
      // Refresh profile to show updated XP/streak in sidebar
      setProfile(prev => ({ ...prev, xp: data.new_total, level: data.new_level, streak_days: data.streak_days }));
      setTimeout(() => setXpToast(null), 3000);
    }
  };
  window.addEventListener('quanticle-xp', handler as EventListener);
  return () => window.removeEventListener('quanticle-xp', handler as EventListener);
}, [accessToken]);
```

Any component awards XP like this (no prop drilling needed):
```typescript
window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'add_paper' } }));
```

Fire this after: saving a paper, saving an experiment log, completing deep research, generating a protocol.

---

## TASK 6 — XP TOAST + SIDEBAR STATS (frontend)

### 6A. XPToast.tsx (new component)

```tsx
// src/components/XPToast.tsx
interface Props {
  xpGained: number;
  newLevel: number;
  leveledUp: boolean;
  streakDays: number;
  streakBroken: boolean;
}

export default function XPToast({ xpGained, newLevel, leveledUp, streakDays, streakBroken }: Props) {
  return (
    <div className="fixed bottom-24 right-4 z-50 flex flex-col gap-2 pointer-events-none"
         style={{ animation: 'xpSlideUp 3s ease forwards' }}>
      <div className="bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-3">
        <span className="text-xl">⚡</span>
        <div>
          <p className="font-bold text-sm">+{xpGained} XP</p>
          {streakBroken
            ? <p className="text-xs opacity-80">Streak reset — keep going!</p>
            : streakDays > 1
              ? <p className="text-xs opacity-80">🔥 {streakDays} day streak!</p>
              : null}
        </div>
      </div>
      {leveledUp && (
        <div className="bg-[#00C2A8] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-3">
          <span className="text-xl">🎉</span>
          <p className="font-bold text-sm">Level {newLevel} Researcher!</p>
        </div>
      )}
    </div>
  );
}
```

Add to `src/index.css` (or wherever global CSS lives):
```css
@keyframes xpSlideUp {
  0% { transform: translateY(20px); opacity: 0; }
  15% { transform: translateY(0); opacity: 1; }
  75% { opacity: 1; }
  100% { transform: translateY(-8px); opacity: 0; }
}
```

In `App.tsx`: add `const [xpToast, setXpToast] = useState<{xpGained: number; newLevel: number; leveledUp: boolean; streakDays: number; streakBroken: boolean} | null>(null)`. Render `{xpToast && <XPToast {...xpToast} />}` near the bottom of the JSX (outside any overflow-hidden containers).

### 6B. Sidebar XP Bar (App.tsx)

At the TOP of the sidebar content (before phase groups), insert:

```tsx
{/* Gamification bar — pulls from profile state which is already fetched on mount */}
{profile?.xp !== undefined && (
  <div className="px-3 py-3 mb-1 border-b border-[#2a3050]">
    <div className="flex items-center justify-between mb-2">
      <div className="flex items-center gap-1.5">
        <span className="text-orange-400">🔥</span>
        <span className="text-white font-bold text-sm">{profile.streak_days || 0}</span>
        <span className="text-gray-500 text-xs">day streak</span>
      </div>
      <div className="bg-[#00C2A8]/20 border border-[#00C2A8]/40 rounded-full px-2.5 py-0.5">
        <span className="text-[#00C2A8] text-xs font-bold">Lv {profile.level || 1}</span>
      </div>
    </div>
    {/* XP progress bar to next level */}
    {(() => {
      const calcLevelXp = (lv: number) => Math.pow(lv - 1, 2) * 100;
      const currentLvXp = calcLevelXp(profile.level || 1);
      const nextLvXp = calcLevelXp((profile.level || 1) + 1);
      const progress = Math.min(100, ((profile.xp - currentLvXp) / (nextLvXp - currentLvXp)) * 100);
      return (
        <>
          <div className="w-full h-1.5 bg-[#2a3050] rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-[#00C2A8] to-teal-300 rounded-full transition-all duration-700"
                 style={{ width: `${progress}%` }} />
          </div>
          <p className="text-[10px] text-gray-500 mt-0.5 text-right">{profile.xp || 0} XP · next Lv {(profile.level || 1) + 1} at {nextLvXp} XP</p>
        </>
      );
    })()}
  </div>
)}
```

The `profile` object is already fetched on mount in App.tsx and kept in state — just add the new columns (`xp`, `level`, `streak_days`) to the `Profile` type in `src/types.ts`.

---

## TASK 7 — ACTIVITY HEATMAP (server.ts + src/components/ActivityHeatmap.tsx)

### 7A. Endpoint

```
GET /api/profile/activity-heatmap
Auth: requireAuth
```

```typescript
app.get('/api/profile/activity-heatmap', requireAuth, async (req: any, res) => {
  const oneYearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
  
  const { data: logs } = await supabaseAdmin
    .from('activity_log')
    .select('created_at, xp_earned')
    .eq('user_id', req.user.id)
    .gte('created_at', oneYearAgo);
  
  // Aggregate by date
  const activityByDate: Record<string, { count: number; xp: number }> = {};
  (logs || []).forEach((item: any) => {
    const date = item.created_at.split('T')[0];
    if (!activityByDate[date]) activityByDate[date] = { count: 0, xp: 0 };
    activityByDate[date].count += 1;
    activityByDate[date].xp += item.xp_earned || 0;
  });
  
  res.json({ activityByDate, total_active_days: Object.keys(activityByDate).length });
});
```

### 7B. ActivityHeatmap.tsx (new component)

SVG heatmap — 52 columns (weeks) × 7 rows (days). Renders the past 365 days.

```tsx
// src/components/ActivityHeatmap.tsx
import { useState, useEffect } from 'react';
import { apiFetch } from '../lib/apiFetch';

interface Props {
  accessToken: string | null;
  compact?: boolean; // compact=true shows only 12 weeks (for dashboard)
}

export default function ActivityHeatmap({ accessToken, compact = false }: Props) {
  const [data, setData] = useState<Record<string, { count: number; xp: number }>>({});
  const [tooltip, setTooltip] = useState<{ date: string; count: number; xp: number; x: number; y: number } | null>(null);
  
  useEffect(() => {
    apiFetch('/api/profile/activity-heatmap', {}, accessToken)
      .then(r => r.json())
      .then(d => setData(d.activityByDate || {}));
  }, [accessToken]);
  
  // Build 52 weeks × 7 days grid
  const weeks = compact ? 12 : 52;
  const today = new Date();
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - (weeks * 7));
  
  const cellSize = compact ? 10 : 12;
  const gap = 2;
  const width = weeks * (cellSize + gap);
  const height = 7 * (cellSize + gap);
  
  const getColor = (count: number) => {
    if (count === 0) return '#1a1f3a';
    if (count === 1) return '#00C2A840';
    if (count <= 3) return '#00C2A870';
    if (count <= 6) return '#00C2A8B0';
    return '#00C2A8';
  };
  
  const cells: { x: number; y: number; date: string; count: number; xp: number }[] = [];
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + w * 7 + d);
      if (date > today) continue;
      const dateStr = date.toISOString().split('T')[0];
      const activity = data[dateStr] || { count: 0, xp: 0 };
      cells.push({ x: w * (cellSize + gap), y: d * (cellSize + gap), date: dateStr, ...activity });
    }
  }
  
  // Month labels
  const months: { label: string; x: number }[] = [];
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + w * 7);
    if (d.getMonth() !== lastMonth) {
      months.push({ label: d.toLocaleString('default', { month: 'short' }), x: w * (cellSize + gap) });
      lastMonth = d.getMonth();
    }
  }
  
  return (
    <div className="relative">
      <p className="text-[10px] text-gray-500 uppercase tracking-widest mb-2">Research Activity</p>
      <svg width={width} height={height + 16} className="overflow-visible">
        {/* Month labels */}
        {months.map(m => (
          <text key={m.label + m.x} x={m.x} y={height + 14} className="fill-gray-500" style={{ fontSize: 9 }}>{m.label}</text>
        ))}
        {/* Activity cells */}
        {cells.map(cell => (
          <rect
            key={cell.date}
            x={cell.x} y={cell.y}
            width={cellSize} height={cellSize}
            rx={2}
            fill={getColor(cell.count)}
            onMouseEnter={() => setTooltip({ ...cell, x: cell.x, y: cell.y })}
            onMouseLeave={() => setTooltip(null)}
            className="cursor-pointer transition-opacity hover:opacity-80"
          />
        ))}
      </svg>
      {/* Tooltip */}
      {tooltip && tooltip.count > 0 && (
        <div className="absolute z-10 bg-[#0a0e27] border border-[#2a3050] rounded-lg px-2.5 py-1.5 text-xs pointer-events-none shadow-xl"
             style={{ left: tooltip.x, top: tooltip.y - 45 }}>
          <p className="text-white font-medium">{tooltip.date}</p>
          <p className="text-gray-400">{tooltip.count} actions · {tooltip.xp} XP</p>
        </div>
      )}
    </div>
  );
}
```

Show `<ActivityHeatmap accessToken={accessToken} compact={true} />` in `DashboardHome.tsx` — place it in a card below the streak counter. Show the full 52-week version on a "Profile" page (add a small profile icon in the sidebar footer that navigates to a `profile` tab).

---

## TASK 8 — DAILY GOAL CARD (DashboardHome.tsx + server.ts)

### 8A. Daily goals endpoint (server.ts)

```
GET /api/daily-goals/today
Auth: requireAuth
Returns: { goals: [{id, label, xp, done}], all_done: boolean, xp_available: number }

POST /api/daily-goals/complete
Auth: requireAuth  
Body: { goal_id: string }
Returns: { xp_awarded, all_done, bonus_xp? }
```

```typescript
const DAILY_GOALS = [
  { id: 'paper', label: 'Add or read a paper', xp: 15, icon: '📄' },
  { id: 'log', label: 'Log an experiment', xp: 20, icon: '🧪' },
  { id: 'helix', label: 'Ask Helix a question', xp: 10, icon: '🧬' },
];

app.get('/api/daily-goals/today', requireAuth, async (req: any, res) => {
  const today = new Date().toISOString().split('T')[0];
  const { data } = await supabaseAdmin
    .from('daily_goals')
    .select('goals_completed')
    .eq('user_id', req.user.id)
    .eq('date', today)
    .single();
  
  const completed = data?.goals_completed || [];
  const goals = DAILY_GOALS.map(g => ({ ...g, done: completed.includes(g.id) }));
  const allDone = goals.every(g => g.done);
  
  res.json({ goals, all_done: allDone, xp_available: goals.filter(g => !g.done).reduce((s, g) => s + g.xp, 0) });
});

app.post('/api/daily-goals/complete', requireAuth, async (req: any, res) => {
  const { goal_id } = req.body;
  const today = new Date().toISOString().split('T')[0];
  
  const { data: existing } = await supabaseAdmin.from('daily_goals').select('*').eq('user_id', req.user.id).eq('date', today).single();
  const completed = existing?.goals_completed || [];
  if (completed.includes(goal_id)) return res.json({ already_done: true });
  
  const newCompleted = [...completed, goal_id];
  const allDone = DAILY_GOALS.every(g => newCompleted.includes(g.id));
  
  // Upsert today's record
  await supabaseAdmin.from('daily_goals').upsert({
    user_id: req.user.id,
    date: today,
    goals_completed: newCompleted,
    xp_awarded: newCompleted.reduce((s, id) => s + (DAILY_GOALS.find(g => g.id === id)?.xp || 0), 0),
  }, { onConflict: 'user_id,date' });
  
  const goal = DAILY_GOALS.find(g => g.id === goal_id);
  const xpResult = await awardXP(req.user.id, `daily_goal_${goal_id}`, goal?.xp || 10);
  
  let bonusXp = 0;
  if (allDone) {
    bonusXp = 30;
    await awardXP(req.user.id, 'complete_daily_goals', 30);
  }
  
  res.json({ ...xpResult, all_done: allDone, bonus_xp: bonusXp });
});
```

### 8B. Daily goal auto-completion wiring

When these actions succeed, also call `POST /api/daily-goals/complete` server-side (fire and forget):
- Paper added → complete goal `'paper'`
- Experiment log saved → complete goal `'log'`  
- Helix chat message sent → complete goal `'helix'`

### 8C. Daily Goal Card in DashboardHome.tsx

Replace "What's Next?" card at top of dashboard:

```tsx
// Fetch goals on mount: GET /api/daily-goals/today
// State: goals array, allDone boolean

<div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-4 mb-4">
  <div className="flex items-center justify-between mb-3">
    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
      <span>🎯</span> Today's Research Goals
    </h3>
    {/* Circular progress */}
    <svg width="36" height="36" viewBox="0 0 36 36">
      <circle cx="18" cy="18" r="14" fill="none" stroke="#2a3050" strokeWidth="3" />
      <circle cx="18" cy="18" r="14" fill="none" stroke="#00C2A8" strokeWidth="3"
        strokeDasharray={`${(completedCount / 3) * 87.96} 87.96`}
        strokeLinecap="round" transform="rotate(-90 18 18)"
        style={{ transition: 'stroke-dasharray 0.5s ease' }} />
      <text x="18" y="22" textAnchor="middle" fill="white" fontSize="10" fontWeight="bold">
        {completedCount}/3
      </text>
    </svg>
  </div>
  
  <div className="flex flex-col gap-2">
    {goals.map(goal => (
      <div key={goal.id} className={`flex items-center gap-3 p-2 rounded-lg transition-all ${goal.done ? 'opacity-60' : 'bg-[#0a0e27]/50'}`}>
        <span className="text-lg">{goal.icon}</span>
        <span className={`text-sm flex-1 ${goal.done ? 'line-through text-gray-500' : 'text-gray-200'}`}>
          {goal.label}
        </span>
        {goal.done
          ? <span className="text-[#00C2A8] text-lg">✓</span>
          : <span className="text-[10px] font-mono text-[#00C2A8] bg-[#00C2A8]/10 px-1.5 py-0.5 rounded">+{goal.xp} XP</span>
        }
      </div>
    ))}
  </div>
  
  {allDone && (
    <div className="mt-3 p-2 bg-emerald-900/30 border border-emerald-700/40 rounded-lg text-center">
      <p className="text-emerald-400 text-sm font-bold">🎉 All done! +30 bonus XP</p>
    </div>
  )}
</div>
```

---

## VERIFICATION CHECKLIST

- [ ] `tsc --noEmit` zero errors
- [ ] SQL migration block is in `server.ts` as a comment — contains all 5 statements
- [ ] `CITATION_REQUIREMENT` is appended in `callAI`, `callAIWithRAG`, AND `callAIStructured`
- [ ] `extractCitations` and `enrichCitations` (with 3s timeout) exist in `server.ts`
- [ ] `citations` field is returned by: deep-research, literature-review, peer-review, protocol, troubleshooting, experimental-design, daily-briefing, helix-chat, autopilot/synthesize
- [ ] `CitationStrip` renders in: DashboardHome, ProtocolGenerator, LiteratureReview, TroubleshootingMaterials, ExperimentalDesign, PaperManagement, HelixMascot
- [ ] Inline `[PMID:XXXXXXX]` renders as clickable teal chips in `AIResponseRenderer`
- [ ] `POST /api/papers/:pmid/citation-context` exists — only fires on button click, caches in `papers.citation_context_json`
- [ ] Citation badges (✓ N supporting / ✗ N contradicting) appear on paper cards when `citation_context_json` is populated
- [ ] `POST /api/ai/manuscript/generate` returns error when logs < 2; returns manuscript + citations when data exists
- [ ] `ManuscriptGenerator.tsx` renders empty state, loading stepper, and final output with `CitationStrip`
- [ ] ManuscriptGenerator added to sidebar under SYNTHESIZE phase
- [ ] `awardXP()` function exists and updates `profiles.xp`, `profiles.level`, `profiles.streak_days`, `profiles.last_activity_date`
- [ ] `awardXP()` inserts a row into `activity_log` for every XP award
- [ ] XP is awarded (fire-and-forget) after: add_paper, add_experiment_log, deep_research, literature_review, generate_protocol, peer_review, daily_briefing, helix_chat, generate_manuscript
- [ ] `POST /api/xp/award` endpoint exists
- [ ] `window.dispatchEvent('quanticle-xp')` pattern is in App.tsx and fires correctly after paper/log actions
- [ ] XPToast appears in bottom-right with xpSlideUp animation, auto-dismisses after 3s
- [ ] Sidebar shows 🔥 streak + Lv badge + XP progress bar (no localStorage — pulled from `profile` state)
- [ ] `GET /api/profile/activity-heatmap` queries `activity_log` table and returns `activityByDate`
- [ ] `ActivityHeatmap` SVG renders with correct color intensity (4 levels)
- [ ] Compact heatmap (12 weeks) in DashboardHome, full heatmap (52 weeks) on profile page
- [ ] `GET /api/daily-goals/today` and `POST /api/daily-goals/complete` work correctly
- [ ] Daily goal completion triggers server-side (no localStorage)
- [ ] Daily goal card shows circular progress ring and goal checklist
- [ ] Zero `localStorage` usage for any user data (only UI prefs like sidebar collapse)
- [ ] All API calls use relative URLs — no hardcoded `localhost`

## REPORT

List every file modified or created. Confirm `tsc --noEmit`. Show one sample XP award + response. Confirm citation injection by showing one truncated system prompt with `CITATION_REQUIREMENT` visible.
