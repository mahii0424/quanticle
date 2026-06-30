# Freebuff Prompt — Full Polish & End-to-End Fix

## CONTEXT

This is a targeted polish pass. All architecture from previous sessions is in place.
The specific broken things are identified below — fix them exactly as described.
No new features. `tsc --noEmit` zero errors required.

---

## FIX 1 — Add citations to 4 endpoints that return `undefined` (server.ts)

These endpoints call AI but never run `extractCitations` / `enrichCitations`, so the frontend receives `citations: undefined` and CitationStrip renders nothing.

**Pattern to apply to each endpoint:**
```typescript
// After the AI call produces text, add:
const pmids = extractCitations(typeof aiText === 'string' ? aiText : '');
const citations = await enrichCitations(pmids); // has 3s timeout, never crashes
// Then include citations in res.json(...)
```

### 1A. `POST /api/ai/protocol` (line ~1658 in server.ts)

Currently: `res.json({ markdown })`

Change to:
```typescript
const pmids = extractCitations(markdown);
const citations = await enrichCitations(pmids);
res.json({ markdown, citations });
```

### 1B. `POST /api/ai/experimental-design` (line ~2856)

Currently calls `callAI(userPrompt, systemPrompt)` and returns `res.json({ designMarkdown })`.

First add `requireAuth` middleware (it's currently missing — this endpoint has no auth):
```typescript
app.post("/api/ai/experimental-design", requireAuth, async (req: any, res) => {
```

Then after the AI call:
```typescript
const designMarkdown = await callAI(userPrompt, systemPrompt);
const pmids = extractCitations(designMarkdown as string);
const citations = await enrichCitations(pmids);
res.json({ designMarkdown, citations });
```

### 1C. `POST /api/ai/troubleshooting` (line ~2887)

Currently missing auth and doesn't return citations. Add `requireAuth` and:
```typescript
app.post("/api/ai/troubleshooting", requireAuth, async (req: any, res) => {
  // ... existing logic ...
  const troubleMarkdown = await callAI(userPrompt, systemPrompt);
  const pmids = extractCitations(troubleMarkdown as string);
  const citations = await enrichCitations(pmids);
  res.json({ troubleMarkdown, citations });
```

Find what field name the existing endpoint uses for its response (check the existing `res.json` call) and keep it consistent — just add `citations` alongside it.

### 1D. `POST /api/ai/daily-briefing` (line ~2105)

Currently: `res.json({ briefing: briefingText })`

Change to:
```typescript
const pmids = extractCitations(briefingText as string);
const citations = await enrichCitations(pmids);
res.json({ briefing: briefingText, citations });
```

### 1E. `POST /api/ai/peer-review` (line ~1906)

Check if this endpoint already returns citations. If not, find the AI call that produces the review text and add the same pattern.

---

## FIX 2 — Wire CitationStrip into HelixMascot (HelixMascot.tsx)

Helix is the most visible AI feature. Citations must appear after every assistant message.

Find the message interface in HelixMascot.tsx. It currently has fields like `role`, `content`, `structured`. Add:
```typescript
citations?: Array<{ pmid: string; title: string; authors: string; year: number; url: string }>;
```

When the Helix API response comes back from `POST /api/ai/copilot/chat`, the response has a `citations` field (added in a previous session — confirm it's there, add if not using the same `extractCitations`/`enrichCitations` pattern). Store it on the message:
```typescript
// When pushing assistant message to messages array:
setMessages(prev => [...prev, {
  role: 'assistant',
  content: data.message || '',
  structured: data.structured,
  citations: data.citations || [],  // ADD THIS
}]);
```

In the message rendering JSX, after the existing `AIResponseRenderer` or text block for assistant messages, add:
```tsx
import CitationStrip from './CitationStrip'; // add import at top

// In the message render, after the content:
{message.role === 'assistant' && message.citations && message.citations.length > 0 && (
  <CitationStrip citations={message.citations} compact={true} />
)}
```

---

## FIX 3 — Fix `citations={undefined}` in ProtocolGenerator and TroubleshootingMaterials

### ProtocolGenerator.tsx (line ~949)
Currently: `<CitationStrip citations={undefined} />`

Find where the protocol API response is stored in component state. After Fix 1A, the endpoint now returns `{ markdown, citations }`. Update the state to store both:
```typescript
// State should be something like:
const [protocolResult, setProtocolResult] = useState<{ markdown: string; citations: any[] } | null>(null);

// After API call:
const data = await response.json();
setProtocolResult({ markdown: data.markdown, content: data.markdown, citations: data.citations || [] });

// In JSX:
<CitationStrip citations={protocolResult?.citations} />
```

Find the exact state variable name by searching for where `markdown` from the protocol response is stored, then add `citations` to it.

### TroubleshootingMaterials.tsx (line ~247)
Same pattern — currently `<CitationStrip citations={undefined} />`. After Fix 1C adds citations to the endpoint response, update the component to store and pass `citations` from the API response.

---

## FIX 4 — Duplicate CITATION_REQUIREMENT in callAIWithRAG (server.ts)

Line ~490 has an old inline citation note AND line ~493 appends the full `CITATION_REQUIREMENT`. The old one at line 490 is redundant. Remove it:

Find this block in `callAIWithRAG`:
```typescript
retrievedPapers.length > 0
  ? `\n\nCITATION REQUIREMENT: You have been provided with real PubMed papers above...`
  : '',
```
Remove that entire ternary (the old short version). The full `CITATION_REQUIREMENT` constant is already appended on the next line (`finalSystemPrompt = augmentedSystemPrompt + '\n\n' + CITATION_REQUIREMENT`) — that's the one that should remain.

---

## FIX 5 — Experimental Design and Troubleshooting: pass user context (server.ts)

Both endpoints currently have NO user context injected into the AI call — they use raw `callAI` without `ctx`. Since we're adding `requireAuth`, also add context:

```typescript
app.post("/api/ai/experimental-design", requireAuth, async (req: any, res) => {
  const ctx = await buildResearchContext(req.user.id); // ADD THIS
  // ... build prompts as before ...
  const designMarkdown = await callAIWithRAG(
    idea,                          // query for RAG retrieval
    userPrompt,
    systemPrompt,
    'experimental-design',
    ctx,
    false,
    5
  );
  // ...
```

Same for troubleshooting — use `callAIWithRAG` with the technique/symptom as the RAG query.

---

## FIX 6 — Visual polish pass (frontend)

### 6A. Empty state screens for new features

Every tab should have a useful empty state. Check these and add empty states if missing:

**ManuscriptGenerator.tsx** — already has a requirements card ✅. Verify it renders correctly when `activeProjectId` is undefined (user has no project). If `!activeProjectId`, show:
```tsx
<div className="flex flex-col items-center justify-center h-64 gap-3 text-center">
  <span className="text-4xl">📄</span>
  <p className="text-white font-semibold">No active project yet</p>
  <p className="text-gray-400 text-sm">Create a project and add experiment logs first, then come back to draft your paper.</p>
  <button onClick={() => onSelectTab?.('projects')} className="text-[#00C2A8] text-sm hover:underline">
    Go to Lab Logger →
  </button>
</div>
```
`ManuscriptGenerator` needs an `onSelectTab?: (tab: string) => void` prop. Pass it from App.tsx where the component is rendered.

**ActivityHeatmap** — already has empty state ✅

**CitationStrip** — already returns null when no citations ✅

### 6B. Loading skeletons

In `DashboardHome.tsx`, when `dailyGoals` is still `[]` (loading), show 3 skeleton rows instead of nothing:
```tsx
{dailyGoals.length === 0 ? (
  <div className="flex flex-col gap-2">
    {[1,2,3].map(i => (
      <div key={i} className="h-10 bg-[#2a3050]/50 rounded-lg animate-pulse" />
    ))}
  </div>
) : (
  // existing goals list
)}
```

### 6C. Helix chat input — fix mobile keyboard overlap

In `HelixMascot.tsx`, the chat input at the bottom may be hidden by the mobile keyboard. Add `pb-safe` or ensure the input container has:
```tsx
className="... pb-4 sm:pb-2"
style={{ paddingBottom: 'env(safe-area-inset-bottom, 16px)' }}
```

### 6D. Sidebar XP bar — only show when user has xp data

The XP bar currently renders even when `profile.xp` is `undefined` (new users who haven't been awarded any XP yet). Guard it:
```tsx
{(profile?.xp !== undefined || profile?.streak_days !== undefined) && (
  // ... XP bar JSX
)}
```
For brand new users with no XP, default gracefully: show `0 XP` and `Lv 1` rather than hiding entirely.

### 6E. Fix `citations={undefined}` showing "Sources (0)" 

In `CitationStrip.tsx`, make sure the null check handles both `undefined` AND empty array:
```tsx
if (!citations?.length) return null;
```
This already handles it — verify it's `?.length` not just `!citations`.

---

## FIX 7 — Smoke test the 5 most critical user flows (verify and fix any broken paths)

Manually trace through these flows in the code and fix any broken steps:

### Flow 1: Add a paper → XP fires → sidebar updates
- User adds paper in PaperManagement.tsx
- `window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'add_paper' } }))` fires
- App.tsx handler calls `POST /api/xp/award`
- `profile.xp` and `profile.streak_days` update in state
- Sidebar XP bar animates to new value
- XPToast appears for 3 seconds

Verify each step is connected. If `quanticle-xp` event isn't fired after paper save in PaperManagement, add it to the success handler.

### Flow 2: Deep research → citations appear
- User runs deep research
- Response includes `citations` array
- LiteratureReview.tsx passes citations to `<CitationStrip>`
- PMIDs render as clickable teal chips in the response text
- Sources section appears at bottom

### Flow 3: Helix chat → literature-grounded response with citations
- User sends message
- Response comes back with `structured` and `citations`
- AIResponseRenderer renders structured blocks
- CitationStrip renders below the message (after Fix 2)

### Flow 4: Daily goals auto-complete
- User adds a paper
- Server-side: `POST /api/daily-goals/complete` fires with `goal_id: 'paper'`
- User opens dashboard → goal shows as checked
- Circular progress ring advances

Confirm `POST /api/daily-goals/complete` is being called server-side after paper add (in `POST /api/papers`). If not, add it:
```typescript
// In POST /api/papers, after successful insert, fire-and-forget:
apiFetch('/api/daily-goals/complete', { method: 'POST', body: JSON.stringify({ goal_id: 'paper' }) }, /* server-side fetch */);
// NOTE: This is server-to-server. Use supabaseAdmin to directly upsert into daily_goals table instead:
// (call the same logic as the /api/daily-goals/complete handler — extract it into a helper function)
```

Better pattern: create a `completeDailyGoal(userId: string, goalId: string)` helper in server.ts and call it from `POST /api/papers`, `POST /api/projects/:id/logs`, and `POST /api/ai/copilot/chat`.

### Flow 5: Manuscript generation
- User has project + 2+ logs + 1+ paper
- Clicks "Generate Draft" in ManuscriptGenerator
- Loading stepper animates through 5 steps
- Manuscript renders with amber `[STUDENT: ...]` markers
- CitationStrip shows at bottom
- Copy button works

---

## VERIFICATION

- [ ] `tsc --noEmit` zero errors
- [ ] `POST /api/ai/protocol` returns `{ markdown, citations }`
- [ ] `POST /api/ai/experimental-design` has `requireAuth`, returns `{ designMarkdown, citations }`, uses `callAIWithRAG`
- [ ] `POST /api/ai/troubleshooting` has `requireAuth`, returns text + `citations`, uses `callAIWithRAG`
- [ ] `POST /api/ai/daily-briefing` returns `{ briefing, citations }`
- [ ] `POST /api/ai/peer-review` returns citations
- [ ] HelixMascot message interface has `citations` field
- [ ] CitationStrip renders after each Helix assistant message when citations exist
- [ ] ProtocolGenerator no longer passes `citations={undefined}` — passes real array
- [ ] TroubleshootingMaterials no longer passes `citations={undefined}`
- [ ] Duplicate old CITATION_REQUIREMENT ternary removed from `callAIWithRAG`
- [ ] Experimental design and troubleshooting use `callAIWithRAG` with user context
- [ ] ManuscriptGenerator shows navigation button to projects tab when no activeProjectId
- [ ] Daily goal card shows loading skeleton (3 pulsing rows) before goals load
- [ ] `completeDailyGoal` helper exists and is called after paper add, log add, helix chat
- [ ] XP event fires after paper add in PaperManagement.tsx
- [ ] XPToast appears and disappears correctly

## REPORT

List every file changed. `tsc --noEmit` confirmation. Show one example of a Helix response with citations attached.
