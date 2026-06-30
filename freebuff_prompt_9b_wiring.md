# Freebuff Prompt — Prompt 9 Gap Fixes (Wiring Only)

## CONTEXT

Previous session built all the backend endpoints and created new components but didn't wire them together.
This prompt fixes exactly 5 known gaps. No new features. Everything listed here already exists — just connect it.

Stack: React/Vite + Express TypeScript. All API calls use relative URLs (`/api/...`). Dark theme: `#0a0e27` bg, `#1a1f3a` surfaces, `#00C2A8` teal brand.

## GROUND RULES

- `tsc --noEmit` zero errors
- No new features — fix and wire only what's listed
- Do not touch endpoints that are already working

---

## FIX 1 — CITATION_REQUIREMENT in callAI and callAIStructured (server.ts)

The `CITATION_REQUIREMENT` constant exists but is only injected in `callAIWithRAG`. It must be in ALL three call paths.

**In `callAI()`:** Find where the messages array is built (the array passed to the Groq/Mistral/etc. API). The system message is one element of that array. Append `CITATION_REQUIREMENT` to the system message content:
```typescript
// Find the system message construction and change:
{ role: 'system', content: systemPrompt }
// To:
{ role: 'system', content: `${systemPrompt}\n\n${CITATION_REQUIREMENT}` }
```

**In `callAIStructured()`:** Same — find where it builds its system message and append `CITATION_REQUIREMENT` to the end.

After fixing, add a `console.log('[CITATION] Requirement injected into:', toolName)` inside each function so it's verifiable.

---

## FIX 2 — AIResponseRenderer text blocks: markdown AND PMID chips together (AIResponseRenderer.tsx)

Currently text blocks lost markdown rendering when PMID chip injection was added. The fix: apply PMID transformation AFTER markdown rendering.

The correct approach:
1. Render the markdown text block to HTML string using the existing markdown library (whatever is already imported — likely `marked` or `react-markdown`)
2. THEN apply PMID regex replacement on the resulting HTML string to insert anchor tags

If using `react-markdown`:
```tsx
// For text blocks, use a custom component that:
// 1. Renders markdown normally
// 2. Post-processes the rendered output with renderInlineCitationText()
// The renderInlineCitationText() function already exists in CitationStrip.tsx — import it

// Pattern:
const processedContent = content; // let react-markdown handle markdown
// In the react-markdown `components` prop, intercept `p` and `li` elements
// and apply renderInlineCitationText to their text children
```

If using `marked` + `dangerouslySetInnerHTML`:
```tsx
// 1. Run marked(content) to get HTML string
// 2. Replace [PMID:(\d+)] in the HTML string with the anchor tag HTML
const html = marked(content);
const withCitations = html.replace(
  /\[PMID:(\d+)\]/g,
  `<a href="https://pubmed.ncbi.nlm.nih.gov/$1/" target="_blank" rel="noopener noreferrer"
     class="inline-flex items-center gap-0.5 bg-[#00C2A8]/15 text-[#00C2A8] text-[10px] font-mono px-1 py-0.5 rounded hover:bg-[#00C2A8]/30 transition-colors mx-0.5">
    PMID:$1 ↗
  </a>`
);
// Then render with dangerouslySetInnerHTML={{ __html: withCitations }}
```

Choose whichever approach matches the current implementation. The result must show both formatted markdown (bold, headers, lists) AND clickable PMID chips in the same text block.

---

## FIX 3 — Wire CitationStrip, XPToast, ActivityHeatmap into parent components

### CitationStrip wiring

Import `CitationStrip` from `../components/CitationStrip` (or the correct relative path) and add `<CitationStrip citations={...} />` in these files. Each file already has an AI response section — add CitationStrip directly below the AI text output:

**DashboardHome.tsx:**
- Below the daily briefing text output: `<CitationStrip citations={briefingData?.citations} />`

**ProtocolGenerator.tsx:**
- Below the generated protocol markdown: `<CitationStrip citations={protocolResult?.citations} />`
  State variable name may differ — find where the protocol AI response is stored and add citations.

**LiteratureReview.tsx:**
- Below the synthesis/review output: `<CitationStrip citations={reviewResult?.citations} />`

**TroubleshootingMaterials.tsx:**
- Below the AI response output: `<CitationStrip citations={aiResult?.citations} />`

**ExperimentalDesign.tsx:**
- Below the AI response: `<CitationStrip citations={designResult?.citations} />`

**PaperManagement.tsx:**
- Below the peer review panel text: `<CitationStrip citations={peerReviewResult?.citations} />`

**HelixMascot.tsx:**
- Each assistant message renders AI content. Below each assistant message's `AIResponseRenderer` or text block: `<CitationStrip citations={message.citations} compact={true} />`
- Update the message interface to include `citations?: Array<{pmid: string; title: string; authors: string; year: number; url: string}>` 
- When parsing the Helix API response, extract `response.citations` and store on the message object

### XPToast wiring

In `App.tsx`:
1. Add import: `import XPToast from './components/XPToast'`
2. Add state: `const [xpToast, setXpToast] = useState<{xpGained: number; newLevel: number; leveledUp: boolean; streakDays: number; streakBroken: boolean} | null>(null)`
3. Add the global XP event listener in a `useEffect`:
```typescript
useEffect(() => {
  const handler = async (e: Event) => {
    const { action } = (e as CustomEvent).detail;
    try {
      const result = await apiFetch('/api/xp/award', {
        method: 'POST',
        body: JSON.stringify({ action }),
      }, accessToken);
      if (result.ok) {
        const data = await result.json();
        setXpToast({
          xpGained: data.xp_gained,
          newLevel: data.new_level,
          leveledUp: data.leveled_up,
          streakDays: data.streak_days,
          streakBroken: data.streak_broken,
        });
        // Refresh profile XP/level/streak in sidebar without full reload
        setProfile(prev => ({ ...prev, xp: data.new_total, level: data.new_level, streak_days: data.streak_days }));
        setTimeout(() => setXpToast(null), 3000);
      }
    } catch { /* silently ignore XP errors */ }
  };
  window.addEventListener('quanticle-xp', handler);
  return () => window.removeEventListener('quanticle-xp', handler);
}, [accessToken]); // re-register when token changes
```
4. Render `{xpToast && <XPToast {...xpToast} />}` — place it inside the main app container but OUTSIDE any `overflow-hidden` or `overflow-y-auto` containers so it's never clipped
5. Add `xp`, `level`, `streak_days` to the `Profile` type in `src/types.ts` (all `number`, optional with `?`)

Fire the XP event after these existing actions (find the success handler for each):
- After paper is successfully saved in `PaperManagement.tsx`: `window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'add_paper' } }))`
- After experiment log is saved in `ProjectLogger.tsx`: `window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'add_experiment_log' } }))`
- After deep research completes in `LiteratureReview.tsx` or wherever deep research is triggered: `window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'deep_research' } }))`
- After protocol is generated in `ProtocolGenerator.tsx`: `window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'generate_protocol' } }))`
- After Helix sends a message successfully in `HelixMascot.tsx`: `window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'helix_chat' } }))`

### XP bar in sidebar

In `App.tsx`, find the sidebar JSX (the left panel that contains the phase groups). At the TOP of the sidebar content — before the first phase group but after any logo/branding — add:

```tsx
{profile?.xp !== undefined && (
  <div className="px-3 py-3 mb-1 border-b border-[#2a3050]">
    <div className="flex items-center justify-between mb-2">
      <div className="flex items-center gap-1.5">
        <span className="text-orange-400 text-base">🔥</span>
        <span className="text-white font-bold text-sm">{profile.streak_days || 0}</span>
        <span className="text-gray-500 text-xs">day streak</span>
      </div>
      <div className="bg-[#00C2A8]/20 border border-[#00C2A8]/40 rounded-full px-2.5 py-0.5">
        <span className="text-[#00C2A8] text-xs font-bold">Lv {profile.level || 1}</span>
      </div>
    </div>
    {(() => {
      const lv = profile.level || 1;
      const calcLvXp = (l: number) => Math.pow(Math.max(0, l - 1), 2) * 100;
      const curLvXp = calcLvXp(lv);
      const nextLvXp = calcLvXp(lv + 1);
      const pct = nextLvXp > curLvXp ? Math.min(100, ((profile.xp - curLvXp) / (nextLvXp - curLvXp)) * 100) : 100;
      return (
        <>
          <div className="w-full h-1.5 bg-[#2a3050] rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-[#00C2A8] to-teal-300 rounded-full transition-all duration-700"
                 style={{ width: `${pct}%` }} />
          </div>
          <p className="text-[10px] text-gray-500 mt-0.5 text-right">{profile.xp || 0} XP</p>
        </>
      );
    })()}
  </div>
)}
```

### ActivityHeatmap wiring

In `DashboardHome.tsx`:
1. Import `ActivityHeatmap` from `../components/ActivityHeatmap`
2. Add a card below the streak/briefing section:
```tsx
<div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-4 mb-4">
  <ActivityHeatmap accessToken={accessToken} compact={true} />
</div>
```
3. `DashboardHome.tsx` must already receive `accessToken` as a prop — if it doesn't, add it to the component's Props interface and pass it from `App.tsx` where `<DashboardHome>` is rendered.

---

## FIX 4 — Frontend UIs for Daily Goals and Manuscript Generator

### Daily Goal Card in DashboardHome.tsx

Add a `DailyGoalCard` inline in DashboardHome (no separate file needed — keep it simple):

```tsx
// State (add to DashboardHome):
const [dailyGoals, setDailyGoals] = useState<Array<{id: string; label: string; xp: number; icon: string; done: boolean}>>([]);
const [allGoalsDone, setAllGoalsDone] = useState(false);

// Fetch on mount:
useEffect(() => {
  apiFetch('/api/daily-goals/today', {}, accessToken)
    .then(r => r.json())
    .then(d => { setDailyGoals(d.goals || []); setAllGoalsDone(d.all_done); })
    .catch(() => {});
}, [accessToken]);

// Render at TOP of DashboardHome return, before the briefing card:
<div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-4 mb-4">
  <div className="flex items-center justify-between mb-3">
    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
      <span>🎯</span> Today's Research Goals
    </h3>
    {/* Circular progress ring */}
    <svg width="36" height="36" viewBox="0 0 36 36">
      <circle cx="18" cy="18" r="14" fill="none" stroke="#2a3050" strokeWidth="3"/>
      <circle cx="18" cy="18" r="14" fill="none" stroke="#00C2A8" strokeWidth="3"
        strokeDasharray={`${(dailyGoals.filter(g => g.done).length / Math.max(1, dailyGoals.length)) * 87.96} 87.96`}
        strokeLinecap="round" transform="rotate(-90 18 18)"
        style={{ transition: 'stroke-dasharray 0.5s ease' }}/>
      <text x="18" y="22" textAnchor="middle" fill="white" fontSize="10" fontWeight="bold">
        {dailyGoals.filter(g => g.done).length}/{dailyGoals.length}
      </text>
    </svg>
  </div>
  <div className="flex flex-col gap-2">
    {dailyGoals.map(goal => (
      <div key={goal.id} className={`flex items-center gap-3 p-2 rounded-lg ${goal.done ? 'opacity-50' : 'bg-[#0a0e27]/50'}`}>
        <span className="text-lg">{goal.icon}</span>
        <span className={`text-sm flex-1 ${goal.done ? 'line-through text-gray-500' : 'text-gray-200'}`}>{goal.label}</span>
        {goal.done
          ? <span className="text-[#00C2A8]">✓</span>
          : <span className="text-[10px] font-mono text-[#00C2A8] bg-[#00C2A8]/10 px-1.5 py-0.5 rounded">+{goal.xp} XP</span>
        }
      </div>
    ))}
  </div>
  {allGoalsDone && (
    <div className="mt-3 p-2 bg-emerald-900/30 border border-emerald-700/40 rounded-lg text-center">
      <p className="text-emerald-400 text-sm font-bold">🎉 Daily goals complete! +30 bonus XP</p>
    </div>
  )}
</div>
```

The daily goals auto-complete server-side when actions happen (this was wired in the previous session). The frontend just polls on mount to show current state.

### ManuscriptGenerator.tsx — Create this component

```tsx
// src/components/ManuscriptGenerator.tsx
import { useState } from 'react';
import { FileText, Loader2, AlertCircle, Copy, CheckCheck } from 'lucide-react';
import { apiFetch } from '../lib/apiFetch';
import CitationStrip from './CitationStrip';

interface Props {
  accessToken: string | null;
  activeProjectId?: string;
}

const LOADING_STEPS = [
  'Reading your experiment logs...',
  'Searching relevant literature...',
  'Writing Introduction...',
  'Writing Methods and Results...',
  'Finalizing Discussion...',
];

export default function ManuscriptGenerator({ accessToken, activeProjectId }: Props) {
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [result, setResult] = useState<{ manuscript: string; citations: any[]; word_count: number } | null>(null);
  const [error, setError] = useState<{ message: string; missing?: any } | null>(null);
  const [copied, setCopied] = useState(false);

  const generate = async () => {
    if (!activeProjectId) {
      setError({ message: 'No active project. Create a project and add experiment logs first.' });
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    setLoadingStep(0);

    // Animate through loading steps (visual only)
    const stepInterval = setInterval(() => {
      setLoadingStep(s => Math.min(s + 1, LOADING_STEPS.length - 1));
    }, 2200);

    try {
      const resp = await apiFetch('/api/ai/manuscript/generate', {
        method: 'POST',
        body: JSON.stringify({ project_id: activeProjectId }),
      }, accessToken);
      const data = await resp.json();
      clearInterval(stepInterval);
      if (!resp.ok) {
        setError({ message: data.message || data.error || 'Generation failed', missing: data.missing });
      } else {
        setResult(data);
        window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'generate_manuscript' } }));
      }
    } catch (e) {
      clearInterval(stepInterval);
      setError({ message: 'Network error. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  const copyMarkdown = () => {
    if (!result) return;
    navigator.clipboard.writeText(result.manuscript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto p-4 gap-4">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#00C2A8]" /> Draft My Paper
          </h2>
          <p className="text-sm text-gray-400 mt-1">
            AI writes your manuscript from your experiment logs and saved papers. Every claim is grounded in real literature.
          </p>
        </div>
        {!loading && (
          <button
            onClick={generate}
            className="shrink-0 bg-[#00C2A8] hover:bg-[#00a896] text-black font-bold text-sm px-4 py-2 rounded-lg transition-colors"
          >
            Generate Draft
          </button>
        )}
      </div>

      {/* Requirements card — always visible */}
      {!result && !loading && (
        <div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-4">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-3">Requirements</p>
          <div className="flex flex-col gap-2 text-sm text-gray-300">
            <div className="flex items-center gap-2">
              <span className="text-[#00C2A8]">✓</span> An active project with a hypothesis
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[#00C2A8]">✓</span> At least 2 experiment log entries (your results)
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[#00C2A8]">✓</span> At least 1 saved paper (for citations)
            </div>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="bg-red-900/30 border border-red-700/50 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-red-300 text-sm font-medium">{error.message}</p>
            {error.missing && (
              <p className="text-red-400/70 text-xs mt-1">
                You have {error.missing.logs_count ?? '?'} logs and {error.missing.papers_count ?? '?'} papers.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-6 flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-[#00C2A8] animate-spin" />
          <div className="flex flex-col gap-2 w-full max-w-xs">
            {LOADING_STEPS.map((step, i) => (
              <div key={step} className={`flex items-center gap-2 text-sm transition-all duration-500 ${i <= loadingStep ? 'text-white' : 'text-gray-600'}`}>
                <span>{i < loadingStep ? '✓' : i === loadingStep ? '⏳' : '○'}</span>
                {step}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="flex flex-col gap-4">
          {/* Stats bar */}
          <div className="flex items-center gap-4 text-xs text-gray-400">
            <span className="bg-[#00C2A8]/10 text-[#00C2A8] px-2 py-1 rounded font-mono">{result.word_count} words</span>
            <span>{result.citations?.length || 0} citations</span>
            <button onClick={copyMarkdown} className="flex items-center gap-1 hover:text-white transition-colors ml-auto">
              {copied ? <><CheckCheck className="w-3.5 h-3.5 text-[#00C2A8]" /> Copied!</> : <><Copy className="w-3.5 h-3.5" /> Copy Markdown</>}
            </button>
          </div>

          {/* Manuscript content */}
          <div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-5 text-sm text-gray-200 leading-relaxed whitespace-pre-wrap font-mono overflow-x-auto"
               style={{ borderLeft: '3px solid #00C2A8' }}>
            {/* Render [STUDENT: ...] markers as amber highlights */}
            {result.manuscript.split(/(\[STUDENT:[^\]]*\])/g).map((part, i) =>
              part.startsWith('[STUDENT:')
                ? <mark key={i} className="bg-amber-900/50 text-amber-300 px-1 rounded not-italic">{part}</mark>
                : <span key={i}>{part}</span>
            )}
          </div>

          <CitationStrip citations={result.citations} />

          <p className="text-xs text-gray-500 italic">
            ✏️ Sections marked <span className="text-amber-400">[STUDENT: ...]</span> need your input. Copy this into WritingAssistant to refine it.
          </p>
        </div>
      )}
    </div>
  );
}
```

**Wire ManuscriptGenerator into App.tsx:**
- Add `import ManuscriptGenerator from './components/ManuscriptGenerator'`
- Add `'manuscript'` to the `activeTab` union type
- Add a sidebar item to the SYNTHESIZE phase group: `{ id: 'manuscript', label: 'Draft My Paper', icon: ScrollText }`
- In the main content area tab switch, add: `activeTab === 'manuscript' && <ManuscriptGenerator accessToken={accessToken} activeProjectId={activeProject?.id} />`

---

## FIX 5 — GET /api/rag/stats endpoint (server.ts)

This endpoint was specified in the previous prompt but not implemented. Add it:

```typescript
app.get('/api/rag/stats', requireAuth, async (_req, res) => {
  const { count } = await supabaseAdmin
    .from('paper_embeddings')
    .select('*', { count: 'exact', head: true });

  const hfConfigured = !!(process.env.HUGGINGFACE_API_KEY && !process.env.HUGGINGFACE_API_KEY.includes('your_hf'));

  res.json({
    papers_in_knowledge_base: count || 0,
    rag_enabled: hfConfigured,
    embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
    vector_dimensions: 384,
  });
});
```

In `DashboardHome.tsx`, fetch this on mount and show a small status line in the header or below the activity heatmap:
```tsx
// Fetch on mount (fire and forget, never block render):
useEffect(() => {
  apiFetch('/api/rag/stats', {}, accessToken)
    .then(r => r.json())
    .then(d => setRagStats(d))
    .catch(() => {});
}, [accessToken]);

// Render (only when RAG is enabled and has papers):
{ragStats?.rag_enabled && ragStats.papers_in_knowledge_base > 0 && (
  <div className="flex items-center gap-1.5 text-[10px] font-mono text-gray-500 mt-1">
    <div className="w-1.5 h-1.5 rounded-full bg-[#00C2A8] animate-pulse" />
    {ragStats.papers_in_knowledge_base} papers in knowledge base
  </div>
)}
```

---

## VERIFICATION

- [ ] `tsc --noEmit` zero errors
- [ ] `callAI()` system message includes `CITATION_REQUIREMENT` — visible in `console.log`
- [ ] `callAIStructured()` system message includes `CITATION_REQUIREMENT`
- [ ] AIResponseRenderer text blocks show BOTH formatted markdown AND clickable PMID chips
- [ ] `CitationStrip` renders below AI output in DashboardHome, ProtocolGenerator, LiteratureReview, TroubleshootingMaterials, ExperimentalDesign, PaperManagement, HelixMascot
- [ ] Helix chat messages include `citations` field and render `<CitationStrip compact={true} />`
- [ ] `XPToast` appears in App.tsx and fires when `quanticle-xp` custom event is dispatched
- [ ] XP event fires after: adding a paper, saving a log, generating a protocol, helix chat, deep research
- [ ] Sidebar shows 🔥 streak + Lv badge + XP progress bar using `profile.xp`, `profile.level`, `profile.streak_days`
- [ ] `Profile` type in `src/types.ts` includes `xp?: number`, `level?: number`, `streak_days?: number`
- [ ] `ActivityHeatmap` renders in DashboardHome (compact, 12 weeks)
- [ ] Daily goal card renders in DashboardHome with circular progress ring
- [ ] `ManuscriptGenerator` component exists and renders in `manuscript` tab
- [ ] ManuscriptGenerator shows empty/requirements state, loading stepper, and result with CitationStrip
- [ ] `[STUDENT: ...]` markers render as amber highlighted text in manuscript
- [ ] `GET /api/rag/stats` returns `{ papers_in_knowledge_base, rag_enabled }`
- [ ] RAG stats indicator renders in DashboardHome when RAG is enabled

## REPORT

Every file modified. `tsc --noEmit` output. Confirm CITATION_REQUIREMENT injection by showing truncated console.log output from one of the fixed functions.
