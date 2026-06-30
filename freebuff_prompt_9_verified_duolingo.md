# Freebuff Prompt — Literature-Verified AI + Duolingo/Claude UI Overhaul

## VISION

Every AI response in Quanticle must cite real PubMed papers inline. No claim without a source.
The UI must feel like Duolingo meets Claude — gamified learning, streaks, XP, achievements,
clean cards, satisfying animations, and a sense of progress. Students should feel smart and
rewarded for doing science.

## GROUND RULES

- `tsc --noEmit` zero errors
- Dark theme stays (`#0a0e27` bg, `#1a1f3a` surfaces, teal `#00C2A8` brand)
- Every new UI element must be mobile-responsive
- No breaking existing functionality
- All AI calls already have RAG context from previous session — build on top of it

---

## TASK 1 — CITATION VERIFICATION LAYER (server.ts)

Every AI response must now include inline literature citations. This is the core identity of Quanticle.

### 1A. Force Citation in All System Prompts

Create a `CITATION_REQUIREMENT` constant at the top of `server.ts`:

```typescript
const CITATION_REQUIREMENT = `
CITATION RULES — YOU MUST FOLLOW THESE:
1. Every factual scientific claim must end with [PMID:XXXXXXX] or [DOI:xxx] in brackets.
2. If retrieved papers (above) support a claim, cite them by PMID.
3. If no retrieved paper supports a claim but it is general scientific consensus, write [Consensus].
4. If you are uncertain or the claim is your inference, write [Inferred — verify].
5. Never fabricate a PMID. If you don't have a source, say so explicitly.
6. End every response with a "## Sources" section listing all cited PMIDs with titles.
EXAMPLE: "CRISPR-Cas9 achieves 70-80% editing efficiency in HEK293 cells [PMID:28931002]."
`;
```

Inject `CITATION_REQUIREMENT` at the END of every system prompt in `callAIWithRAG`, `callAIStructured`, and `callAI`. Place it last so the model treats it as highest priority.

### 1B. Citation Parser (server.ts)

Add a utility function that parses AI output and extracts all cited PMIDs:

```typescript
function extractCitations(text: string): string[] {
  const pmidMatches = text.match(/\[PMID:(\d+)\]/g) || [];
  const pmids = pmidMatches.map(m => m.replace('[PMID:', '').replace(']', ''));
  return [...new Set(pmids)]; // deduplicate
}

async function enrichCitations(pmids: string[]): Promise<Array<{
  pmid: string; title: string; authors: string; year: number; url: string;
}>> {
  if (!pmids.length) return [];
  // Batch fetch from PubMed esummary
  const ids = pmids.slice(0, 10).join(','); // max 10
  try {
    const url = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids}&retmode=json&api_key=${process.env.PUBMED_API_KEY}`;
    const resp = await fetch(url);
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
    return pmids.map(pmid => ({ pmid, title: `PMID ${pmid}`, authors: '', year: 0, url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` }));
  }
}
```

### 1C. Add Citations to All AI Endpoint Responses

For EVERY endpoint that returns AI text, add a `citations` field:

```typescript
// Pattern to add to every AI endpoint response:
const aiText = await callAIWithRAG(...);
const pmids = extractCitations(typeof aiText === 'string' ? aiText : aiText.summary || '');
const citations = await enrichCitations(pmids);
res.json({ ...<existing fields>, text: aiText, citations });
```

Apply to: deep-research, literature-review, peer-review, protocol, troubleshooting, helix chat, experimental-design, daily-briefing, data-interpret, autopilot/synthesize.

---

## TASK 2 — CITATION DISPLAY COMPONENT (src/components/CitationStrip.tsx) — NEW FILE

Create a reusable citation display at the bottom of every AI response.

```tsx
// CitationStrip.tsx
interface Citation {
  pmid: string;
  title: string;
  authors: string;
  year: number;
  url: string;
}

interface Props {
  citations: Citation[];
}

export default function CitationStrip({ citations }: Props) {
  if (!citations?.length) return null;
  return (
    <div className="mt-4 pt-3 border-t border-[#2a3050]">
      <p className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-2">
        Sources ({citations.length})
      </p>
      <div className="flex flex-col gap-1.5">
        {citations.map((c) => (
          <a
            key={c.pmid}
            href={c.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-start gap-2 text-xs text-gray-400 hover:text-[#00C2A8] transition-colors"
          >
            <span className="font-mono text-[#00C2A8] text-[10px] mt-0.5 shrink-0">
              [{c.pmid}]
            </span>
            <span className="leading-snug group-hover:underline">
              {c.title}
              {c.authors && <span className="text-gray-500"> · {c.authors}</span>}
              {c.year > 0 && <span className="text-gray-600"> · {c.year}</span>}
            </span>
            <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity" />
          </a>
        ))}
      </div>
    </div>
  );
}
```

Wire `<CitationStrip citations={response.citations} />` below every AI output in:
- `DashboardHome.tsx` (briefing)
- `ProtocolGenerator.tsx`
- `LiteratureReview.tsx`
- `TroubleshootingMaterials.tsx`
- `ExperimentalDesign.tsx`
- `PaperManagement.tsx` (peer review panel)
- `HelixMascot.tsx` (chat messages — below `AIResponseRenderer`)

Also wire into `AIResponseRenderer.tsx`: add `citations?: Citation[]` to the `StructuredAIResponse` interface and render `<CitationStrip>` at the bottom of every structured response block.

---

## TASK 3 — SMART CITATION BADGES ON PAPERS (server.ts + PaperManagement.tsx)

This is the free Scite.ai clone. For every paper in the user's library, show how many papers support vs contradict it.

### 3A. New endpoint (server.ts):
```
GET /api/papers/:pmid/citation-context
Auth: requireAuth
```

Logic:
1. Fetch papers that cite this PMID using PubMed elink:
   `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/elink.fcgi?dbfrom=pubmed&linkname=pubmed_pubmed_citedin&id={pmid}&retmode=json`
2. Fetch abstracts of the top 8 citing papers
3. Run AI (callAI, no RAG needed): "For each abstract below, does it SUPPORT, CONTRADICT, or just MENTION the finding from paper titled '{title}'? Return JSON: [{pmid, stance: 'support'|'contradict'|'mention', quote: string}]"
4. Return: `{ supporting: number, contradicting: number, mentioning: number, details: [...] }`

Cache result in Supabase `papers` table as `citation_context_json jsonb`. Only re-fetch if older than 7 days.

### 3B. UI in PaperManagement.tsx:

On each paper card, add a small badge row below the title:
```tsx
{paper.citation_context && (
  <div className="flex items-center gap-2 mt-1">
    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-900/40 text-emerald-400">
      ✓ {paper.citation_context.supporting} supporting
    </span>
    {paper.citation_context.contradicting > 0 && (
      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-900/40 text-red-400">
        ✗ {paper.citation_context.contradicting} contradicting
      </span>
    )}
    <span className="text-[10px] text-gray-500">
      {paper.citation_context.mentioning} mentioning
    </span>
  </div>
)}
```

Add "Check Citations" button on paper detail panel — fires the endpoint and shows a detailed breakdown with quotes.

---

## TASK 4 — MANUSCRIPT GENERATOR (server.ts + new component)

The single most valuable feature for a student. One button that drafts their entire paper.

### 4A. Endpoint (server.ts):
```
POST /api/ai/manuscript/generate
Auth: requireAuth
Body: { project_id: string, sections?: string[] }
```

Logic:
```typescript
// 1. Fetch ALL user data for this project
const ctx = await buildResearchContext(userId);
const logs = ctx.recentLogs; // experiment logs = Methods + Results
const papers = ctx.recentPapers; // saved papers = Introduction refs
// Also fetch: protocols from Supabase for this project

// 2. Build a mega-prompt with all content
const manuscriptPrompt = `
You are a scientific writing assistant helping a student researcher draft their paper.
Based on the research data below, write a complete scientific manuscript draft.

## Student's Research Context
Project: ${ctx.activeProject?.title}
Hypothesis: ${ctx.activeProject?.description}

## Their Experiment Logs (Methods + Results source):
${logs.map(l => `[${l.created_at}] ${l.content}`).join('\n\n')}

## Papers They've Read (Introduction + Background source):
${papers.map(p => `- "${p.title}" (${p.year}) — ${p.summary || p.abstract?.slice(0,200)}`).join('\n')}

Write a complete manuscript with these sections:
1. **Title** — specific, informative, under 20 words
2. **Abstract** — 250 words max: Background (2 sentences), Objective (1), Methods (2), Results (2), Conclusion (1)
3. **Introduction** — 400 words: background, why it matters, gap in literature, what this study does. Cite saved papers.
4. **Methods** — 400 words: from their experiment logs. Specific, reproducible, past tense.
5. **Results** — 300 words: describe findings from their logs. No interpretation. Use specific numbers.
6. **Discussion** — 400 words: interpret results, compare to cited papers, limitations, future directions.
7. **References** — all PMIDs cited above in numbered format.

CRITICAL: Cite saved papers by PMID inline. Mark sections that need student review with [STUDENT: add X here].
`;

// 3. Use callAIWithRAG for literature grounding
const manuscript = await callAIWithRAG(
  ctx.activeProject?.title || 'research paper',
  manuscriptPrompt,
  'You are a scientific writing expert helping student researchers write publication-quality papers.',
  'manuscript-generator',
  ctx,
  false,
  8
);

// 4. Extract citations and save draft
const pmids = extractCitations(manuscript as string);
const citations = await enrichCitations(pmids);

// Save to Supabase (reuse systematic_reviews table or gap_sessions)
await supabaseAdmin.from('gap_sessions').insert({
  user_id: userId,
  project_id,
  query: 'manuscript',
  result_json: { manuscript, citations, generated_at: new Date().toISOString() }
});

res.json({ manuscript, citations, word_count: (manuscript as string).split(' ').length });
```

### 4B. New component: `src/components/ManuscriptGenerator.tsx`

UI:
- Header: "📄 Draft My Paper" with teal gradient background
- "Generate Draft" button — fires the endpoint
- Loading state shows animated steps: "Reading your 7 experiment logs..." → "Analyzing 12 papers..." → "Writing Introduction..." → "Writing Methods..." → "Finalizing..."
- Output: TipTap editor (reuse from WritingAssistant) pre-filled with the manuscript
- Sidebar shows: word count, section breakdown (each section's word count), all citations found
- `[STUDENT: add X here]` markers render as amber callout blocks with a pencil icon
- Export buttons: Copy Markdown, Download DOCX (call the existing docx export logic), Download PDF

Add "Draft My Paper" as a new tab in the sidebar under SYNTHESIZE phase. Icon: `FileText`.

---

## TASK 5 — DUOLINGO-STYLE GAMIFICATION SYSTEM

This is what makes students come back every day. Every interaction earns XP. Progress is visible everywhere.

### 5A. XP System (server.ts)

Add `xp` and `level` columns to `profiles` table (migration via supabaseAdmin upsert pattern):
```sql
-- Add to server.ts SQL comment block:
alter table profiles add column if not exists xp integer default 0;
alter table profiles add column if not exists level integer default 1;
alter table profiles add column if not exists streak_days integer default 0;
alter table profiles add column if not exists last_activity_date date;
alter table profiles add column if not exists total_papers_read integer default 0;
alter table profiles add column if not exists total_experiments integer default 0;
```

New endpoint:
```
POST /api/xp/award
Auth: requireAuth
Body: { action: string, amount?: number }
```

XP values (award these fire-and-forget after the relevant action):
```typescript
const XP_TABLE: Record<string, number> = {
  'add_paper': 15,
  'summarize_paper': 25,
  'add_experiment_log': 20,
  'deep_research': 50,
  'literature_review': 40,
  'generate_protocol': 30,
  'peer_review': 35,
  'generate_manuscript': 100,
  'daily_briefing': 10,
  'helix_chat': 5,
  'streak_bonus': 50,
  'first_paper': 50,      // bonus for first paper
  'first_log': 50,        // bonus for first log
};

// Level formula: level = floor(sqrt(xp / 100)) + 1
// Level 1: 0 XP, Level 2: 100 XP, Level 5: 1600 XP, Level 10: 8100 XP
```

After awarding XP, check if the user leveled up and return `{ xp_gained, new_total, leveled_up, new_level }`.

Wire `POST /api/xp/award` as a fire-and-forget call after these actions (frontend-side via `apiFetch`):
- After paper is added
- After experiment log is saved
- After deep research completes
- After protocol is generated
- After manuscript is generated
- On daily first visit (streak)

### 5B. Streak System (server.ts)

In `POST /api/xp/award`, also check and update streak:
```typescript
const today = new Date().toISOString().split('T')[0];
const { data: profile } = await supabaseAdmin.from('profiles').select('streak_days, last_activity_date').eq('id', userId).single();

const lastDate = profile?.last_activity_date;
const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

let newStreak = profile?.streak_days || 0;
if (lastDate === today) {
  // already counted today — no change
} else if (lastDate === yesterday) {
  newStreak += 1; // streak continues
  if (newStreak % 7 === 0) xpGain += XP_TABLE['streak_bonus']; // weekly bonus
} else {
  newStreak = 1; // streak broken
}

await supabaseAdmin.from('profiles').update({
  xp: newXp, level: newLevel, streak_days: newStreak, last_activity_date: today
}).eq('id', userId);
```

### 5C. XP Toast Notification (src/components/XPToast.tsx) — NEW FILE

Duolingo-style floating XP gain notification:
```tsx
// Shows when XP is earned: "+25 XP · Paper Summarized 📄"
// Animates up from bottom-right, fades out after 2.5s
// Green background, white text, XP icon

interface Props {
  xpGained: number;
  action: string;
  leveledUp?: boolean;
  newLevel?: number;
}

export default function XPToast({ xpGained, action, leveledUp, newLevel }: Props) {
  return (
    <div className="fixed bottom-24 right-4 z-50 animate-bounce-up">
      <div className="bg-emerald-500 text-white px-4 py-2 rounded-xl shadow-lg flex items-center gap-2">
        <span className="text-lg">⚡</span>
        <div>
          <p className="font-bold text-sm">+{xpGained} XP</p>
          <p className="text-xs opacity-80">{action}</p>
        </div>
      </div>
      {leveledUp && (
        <div className="mt-2 bg-[#00C2A8] text-white px-4 py-2 rounded-xl shadow-lg flex items-center gap-2">
          <span className="text-lg">🎉</span>
          <p className="font-bold text-sm">Level {newLevel} Researcher!</p>
        </div>
      )}
    </div>
  );
}
```

Add `@keyframes bounce-up { 0% { transform: translateY(20px); opacity: 0; } 20% { transform: translateY(0); opacity: 1; } 80% { opacity: 1; } 100% { opacity: 0; transform: translateY(-10px); } }` to CSS.

Manage XP toast state in `App.tsx`: `const [xpToast, setXpToast] = useState<{xpGained, action, leveledUp?, newLevel?} | null>(null)`. Show for 2.5s then clear. Pass `onXpEarned` callback down to components.

### 5D. Level & Streak Display in Sidebar (App.tsx)

At the TOP of the sidebar (above the phase groups), add a compact stat bar:
```tsx
<div className="px-3 py-2 mb-2 border-b border-[#2a3050]">
  {/* Streak */}
  <div className="flex items-center justify-between mb-1.5">
    <div className="flex items-center gap-1.5">
      <span className="text-orange-400 text-base">🔥</span>
      <span className="text-white font-bold text-sm">{profile.streak_days || 0}</span>
      <span className="text-gray-500 text-xs">day streak</span>
    </div>
    {/* Level badge */}
    <div className="flex items-center gap-1 bg-[#00C2A8]/20 border border-[#00C2A8]/40 rounded-full px-2 py-0.5">
      <span className="text-[#00C2A8] text-xs font-bold">Lv {profile.level || 1}</span>
    </div>
  </div>
  {/* XP Progress Bar */}
  <div className="w-full h-1.5 bg-[#2a3050] rounded-full overflow-hidden">
    <div
      className="h-full bg-gradient-to-r from-[#00C2A8] to-teal-400 rounded-full transition-all duration-700"
      style={{ width: `${xpProgressPercent}%` }}
    />
  </div>
  <p className="text-[10px] text-gray-500 mt-0.5 text-right">{profile.xp || 0} XP</p>
</div>
```

XP needed for next level: `nextLevelXp = Math.pow(profile.level, 2) * 100`. Progress = `((profile.xp - currentLevelXp) / (nextLevelXp - currentLevelXp)) * 100`.

---

## TASK 6 — RESEARCH STREAK HEATMAP (src/components/StreakHeatmap.tsx) — NEW FILE

GitHub contribution graph for research activity. 52 weeks × 7 days.

```tsx
// StreakHeatmap.tsx
// Fetches activity data from Supabase: count of actions per day for the past year
// Uses experiment_logs + papers + protocols tables

// Color scale (days with activity):
// 0 actions: #1a1f3a (empty)
// 1 action:  #00C2A8 at 25% opacity
// 2-3:       #00C2A8 at 50%
// 4-6:       #00C2A8 at 75%
// 7+:        #00C2A8 (full intensity)

// Tooltip on hover: "June 15 — 4 actions: 2 papers, 1 log, 1 protocol"
// Render as an SVG grid (52 columns × 7 rows)
// Label months above the grid
```

New endpoint:
```
GET /api/profile/activity-heatmap
Auth: requireAuth
```

Query:
```typescript
const oneYearAgo = new Date(Date.now() - 365 * 86400000).toISOString();

// Fetch counts from all activity tables
const [logsRes, papersRes, protocolsRes] = await Promise.all([
  supabaseAdmin.from('experiment_logs').select('created_at').eq('user_id', userId).gte('created_at', oneYearAgo),
  supabaseAdmin.from('papers').select('created_at').eq('user_id', userId).gte('created_at', oneYearAgo),
  supabaseAdmin.from('protocols').select('created_at').eq('user_id', userId).gte('created_at', oneYearAgo),
]);

// Aggregate by date
const activityByDate: Record<string, number> = {};
[...(logsRes.data||[]), ...(papersRes.data||[]), ...(protocolsRes.data||[])].forEach(item => {
  const date = item.created_at.split('T')[0];
  activityByDate[date] = (activityByDate[date] || 0) + 1;
});

res.json({ activityByDate });
```

Add the heatmap to the **Profile section** (create a small profile page accessible from sidebar bottom) and also show a mini 4-week version in `DashboardHome.tsx` below the streak counter.

---

## TASK 7 — DUOLINGO-STYLE DAILY GOAL CARD (DashboardHome.tsx)

Replace the current "What's Next?" card with a Duolingo-style daily goal tracker.

```tsx
// Daily Goal Card — shows 3 micro-goals for today
// Each goal is a pill that fills with progress

const dailyGoals = [
  { id: 'paper', label: 'Read a paper', xp: 25, icon: '📄', done: hasDoneToday('paper') },
  { id: 'log', label: 'Log an experiment', xp: 20, icon: '🧪', done: hasDoneToday('log') },
  { id: 'helix', label: 'Ask Helix something', xp: 10, icon: '🧬', done: hasDoneToday('helix') },
];

// Show circular progress ring: 0/3 → 1/3 → 2/3 → 3/3 (full = teal glow animation)
// When all 3 done: confetti burst + "+55 XP Bonus — Daily Goal Complete! 🎉"
```

Track completion in `localStorage` (keyed by date). The XP award fires automatically when each goal is completed via the normal action.

Also add a "Quick Actions" row below the daily goal:
```tsx
// 3 large icon buttons, Duolingo-style:
[
  { label: "Add Paper", icon: "📄", tab: "papers", color: "blue" },
  { label: "Log Experiment", icon: "🧪", tab: "projects", color: "green" },
  { label: "Ask Helix", icon: "🧬", action: "openHelix", color: "teal" },
]
// Each button has hover animation (scale 1.05), teal accent on active state
```

---

## TASK 8 — CLAUDE-STYLE AI RESPONSE CARDS (AIResponseRenderer.tsx)

Upgrade `AIResponseRenderer` to render like Claude — clean cards with clear visual hierarchy.

**Changes to AIResponseRenderer.tsx:**

1. **Text blocks** — render markdown with proper `prose` styling. Headers get teal left border. Bold text uses white instead of gray. Inline code gets dark pill background.

2. **Callout blocks** — add an icon based on type:
   - `info` → 💡 with blue border
   - `warning` → ⚠️ with amber border
   - `success` → ✅ with green border
   - `error`/`contradiction` → 🚨 with red border

3. **Citation inline rendering** — parse `[PMID:XXXXXXX]` in text blocks and render as a small teal chip that opens PubMed on click:
   ```tsx
   // Replace [PMID:12345678] with:
   <a href="https://pubmed.ncbi.nlm.nih.gov/12345678/" target="_blank"
      className="inline-flex items-center gap-0.5 bg-[#00C2A8]/20 text-[#00C2A8] text-[10px] font-mono px-1 py-0.5 rounded hover:bg-[#00C2A8]/30 transition-colors">
     PMID:12345678 ↗
   </a>
   ```

4. **Chart blocks** — add a "Download Chart" button (triggers html2canvas on the chart div).

5. **Table blocks** — add "Copy as CSV" button.

6. **Confidence badge** — show next to response header:
   - ≥0.9: `High confidence · Literature-backed` (green)
   - 0.7-0.9: `Moderate confidence` (amber)
   - <0.7: `Low confidence · Verify manually` (red)

7. **New block type: `evidence_summary`** — renders a horizontal scorecard:
   ```
   Evidence Quality: ████████░░ 4/5 studies support this
   Study Types: 3 RCTs · 1 cohort · 0 case reports
   Recency: Most recent citation: 2024
   ```

---

## TASK 9 — SMART ONBOARDING QUIZ (Onboarding.tsx)

Upgrade the 3-step onboarding to feel like a Duolingo placement test.

**Step 1 — "What type of scientist are you?"** (4 big cards with icons):
- 🧬 Molecular/Cell Biology
- 🔬 Biochemistry/Chemistry  
- 🖥️ Computational/Bioinformatics
- 🌿 Ecology/Environmental

**Step 2 — "What's your experience level?"** (Duolingo-style radio with illustrations):
- 🐣 Just starting out (high school)
- 🎓 Undergraduate researcher
- 🔭 Grad student / postdoc

**Step 3 — "What do you want to accomplish?"** (Multi-select chips):
- 📚 Understand the literature in my field
- 🧪 Design better experiments
- ✍️ Write my first paper
- 📊 Analyze my data
- 🏆 Publish research

**Step 4 — "Let's find your first paper"** (live search):
- Show PubMed search right in the onboarding
- User types their topic → live results → click to add first paper
- This immediately seeds the RAG database and feels like instant value

After completing: award 100 XP "Welcome Bonus" + show "🎉 Your research journey starts now!" with confetti.

---

## TASK 10 — EVIDENCE QUALITY INDICATOR (server.ts + frontend)

Every AI response should show how well evidence-backed it is.

Add to `callAIWithRAG` response: after generating the response, run a quick second AI call (callAI, no RAG):

```typescript
// Evidence quality check (fast, cheap — use Groq directly)
const evidenceCheckPrompt = `
Rate the evidence quality of this AI response on a scale of 0.0-1.0.
Consider: Are claims backed by cited PMIDs? Are citations specific? Are there hedged/inferred claims?
Response to evaluate: "${(aiText as string).slice(0, 500)}"
Reply with ONLY a JSON: {"score": 0.0-1.0, "reason": "one sentence", "uncited_claims": number}
`;
```

Return `evidence_score` alongside the response. Frontend renders it as a small badge.

---

## VERIFICATION CHECKLIST

- [ ] `tsc --noEmit` zero errors
- [ ] `CITATION_REQUIREMENT` injected into ALL AI system prompts
- [ ] `CitationStrip` renders below AI output in ≥5 components
- [ ] Smart citation badges appear on paper cards
- [ ] `POST /api/ai/manuscript/generate` returns full manuscript text + citations
- [ ] ManuscriptGenerator.tsx renders in TipTap with section markers
- [ ] `POST /api/xp/award` endpoint works and updates profile xp/level/streak
- [ ] XP toast appears after: adding paper, saving log, deep research
- [ ] Sidebar shows streak 🔥 + level badge + XP progress bar
- [ ] `GET /api/profile/activity-heatmap` returns activityByDate
- [ ] StreakHeatmap renders as SVG grid with correct color intensity
- [ ] Daily goal card shows 3 goals with completion state
- [ ] PMID references in AI text render as teal clickable chips
- [ ] Confidence badge shows on AI responses
- [ ] Onboarding has 4 steps with scientist type, level, goals, first paper search
- [ ] 100 XP awarded on onboarding completion

## REPORT

List every file modified/created. Show `tsc --noEmit` output. Confirm XP is being awarded by showing a sample API call + response.
