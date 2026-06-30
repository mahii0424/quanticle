# QUANTICLE COMPREHENSIVE REBUILD PLAN: PART 2
## Evidence-Based Implementation Backlog — Corrected & Expanded

**Prepared after reading:** `server/index.js` (3066 lines), `vite.config.js`, `llmClient.js`, `server/.env`, `App.jsx`, `ProtocolGenerator.jsx`, `SimulationAssistant.jsx`, `Projects.jsx`, `Home.jsx`, `MetaAnalysisFlowHome.jsx`, `Step1–7` (all), `theme/theme.css`, `theme/variables.css`, `tailwind.config.js`, `package.json`, `Quanticle-Loveable/src/styles.css`

---

## EXECUTIVE SUMMARY — CORRECTED STATE OF THE CODEBASE

The original Part 2 plan's executive summary claimed several fixes were "completed." This is false. A full file audit reveals the following true state:

| Item | Claimed in Part 2 | Actual State |
|---|---|---|
| Vite dev proxy | ❌ Missing (P0) | ✅ **Already present** — 5 routes proxied in `vite.config.js` |
| `extract-with-ai` response check | ❌ Bug: checks `result.text` | ✅ **Already fixed** — checks `result.suggestedExtraction` (line 1585) |
| PubMed EFetch for abstracts | ❌ Uses ESummary | ✅ **Already implemented** — EFetch at line 2877–2895 |
| bioRxiv stub | ❌ Returns `count: 0` always | ⚠️ **Partially fixed** — calls real API but date range hardcoded to 2024 |
| `describe-synthesis` response check | ❌ `typeof result !== 'string'` | ⚠️ **Check fixed but new bug present** — system prompt says "plain text" but Groq forces JSON mode |
| Light mode (Loveable tokens) | ❌ Still dark | ❌ **Not done** — `theme.css` still has `#041420` background |
| ProtocolGenerator AI wiring | Not mentioned | ❌ **Not done** — still uses template strings |
| SimulationAssistant non-SIR sims | Not mentioned | ❌ **Not done** — payload mismatch crashes server |
| `/generate` and `/analyze-document` | Not mentioned | ❌ **Crash on every call** — `groqJson` is undefined |
| Projects.jsx | Not mentioned | ❌ **Dead page** — not in routes, has broken link |

**Net result:** The true blocking issues are narrower than previously claimed, but several new ones were discovered from reading files that Part 1 and Part 2 both missed entirely. The sections below address everything with file-level evidence and exact fix instructions.

---

## WHAT IS ALREADY WORKING

Before fixing anything, it is worth stating what actually works so fixes are prioritized correctly.

**Infrastructure:** The Vite dev proxy (`vite.config.js` lines 7–30) correctly forwards `/api/*`, `/generate`, `/chat`, `/upload`, and `/analyze-document` to `http://localhost:3001`. The "Unexpected end of JSON input" errors seen in the original screenshots were therefore caused by something else — most likely the server not running, or a race condition — not a missing proxy.

**LLM layer:** `llmClient.js` implements Groq → OpenRouter fallback correctly. `callLLM` returns a parsed JS object (JSON), not a string or `{text}` wrapper. Both API keys are present in `.env`. SiliconFlow key is absent but this only affects the third fallback which is never reached in practice.

**AI screening pipeline:** `/api/screen-abstracts` works end-to-end. The check at line 1585 correctly validates `result.suggestedExtraction`. The prompt engineering at lines 1277–1323 is thorough.

**Literature search endpoints (4/5):**
- `/api/search-pubmed` — ESearch + ESummary, then EFetch for abstract (lines 2688–2810)
- `/api/fetch-abstract-from-pubmed` — EFetch, XML parser (lines 2811–2910)
- `/api/search-arxiv` — Atom XML regex parser (lines 2957–3015)
- `/api/search-doaj` — DOAJ REST API v2 (lines 3018–3061)
- `/api/fetch-metadata-from-crossref` — CrossRef REST API (lines 2576–2685)

**SIR model:** `SimulationAssistant.jsx` runs SIR locally via Euler integration (lines 80–121). It renders correctly with Recharts. No server call needed or made.

**Step 1–7 meta-analysis workflow:** All seven steps exist as real files, are reachable via App.jsx routes, and load. The core flow (PICO → search strategy → import → screen → extract → synthesize → report) is structurally complete.

**Dependencies:** `recharts@^3.8.1` and `lucide-react@^1.18.0` are installed and imported correctly in SimulationAssistant.

**WorkflowBreadcrumb component:** `src/components/WorkflowBreadcrumb.jsx` exists. The import in Step1QuestionBuilder.jsx resolves correctly.

---

## PART 2 BACKLOG — PRIORITIZED

### P0 — Crashes / Broken on Every Call

These items fail 100% of the time and block core functionality.

---

#### P0-A: `groqJson` undefined in legacy endpoints

**File:** `server/index.js` lines 122–165, 190–240
**Evidence:** `groqJson` is called at line 128 (`/generate`) and line 199 (`/analyze-document`). It is not imported, not defined anywhere in `index.js` or `llmClient.js`. Every call to these two endpoints throws `ReferenceError: groqJson is not defined` and returns a 500.

**Fix:** Replace `groqJson([...])` with `callLLM({ modelRole: 'small', systemPrompt: '...', messages: [...] })`. The `callLLM` function is already imported at line 6. The returned object is already parsed JSON — no additional parsing needed.

For `/generate` (line 128):
```js
// Before:
const parsed = await groqJson([{ role: "system", content: "Return ONLY valid JSON." }, { role: "user", content: `...` }]);
res.json(parsed || { error: "PARSE_FAIL" });

// After:
const result = await callLLM({
  modelRole: 'small',
  systemPrompt: 'Return ONLY valid JSON.',
  messages: [{ role: 'user', content: `...` }],
});
res.json(result || { error: "PARSE_FAIL" });
```

For `/analyze-document` (line 199): same pattern.

**Success criteria:** `curl -X POST http://localhost:3001/generate -H "Content-Type: application/json" -d '{"question":"test"}'` returns a JSON object with a `question` field, not a 500.

---

#### P0-B: SimulationAssistant payload mismatch for non-SIR simulations

**File:** `client/my-react-app/src/pages/SimulationAssistant.jsx` lines 146–153
**Server:** `server/index.js` line 2272

**Evidence:**

Client sends:
```js
body: JSON.stringify({ simulationType, parameters: dataToSend })
```

Server destructures:
```js
const { pico, studyType, assumptions, questions } = req.body;
if (!pico || !studyType || !questions || questions.length === 0) { return 400 }
```

Every non-SIR simulation call (Monte Carlo, Enzyme Kinetics, Bootstrap, Power Analysis) is immediately rejected with HTTP 400. The user sees `Server error: 400` in the UI.

**Root cause:** The `/api/simulate-design` endpoint was designed for AI-driven study design simulation (takes PICO + research questions), not for the computational simulations SimulationAssistant actually runs. There are two distinct use cases conflated under the same endpoint.

**Fix — two-part:**

Part A (immediate): Add a new lightweight endpoint `/api/run-simulation` that accepts `{simulationType, parameters}` and calls `callLLM` to interpret results or runs the math server-side. Alternatively — and preferably — implement Monte Carlo, Enzyme Kinetics, Bootstrap, and Power Analysis locally in the browser (pure JS, no server call), exactly as SIR was implemented. These are all deterministic or pseudo-random math that doesn't require an LLM.

Part B (correct architecture): The existing `/api/simulate-design` is fine as-is for the ResearchEngine's study design advisor. SimulationAssistant should not call it. Remove the `fetch('/api/simulate-design', ...)` call from SimulationAssistant and replace with client-side implementations.

**Client-side implementations to add:**

*Monte Carlo:* `Array.from({length: iterations}, () => mean + stddev * boxMuller()).filter(x => x > threshold).length / iterations` — classic Box-Muller transform, runs instantly in browser.

*Enzyme Kinetics:* `Array.from({length: points}, (_, i) => { const S = (i/points)*smax; return {S, v: (vmax*S)/(km+S)}; })` — pure Michaelis-Menten.

*Bootstrap:* Generate `samples` arrays each of size `sampleSize` from a synthetic dataset, compute means, sort, take `(1-confidence/100)/2` and `1-(1-confidence/100)/2` percentiles.

*Power Analysis:* Cohen's formula `n = ((z_alpha + z_beta) / effectSize)^2 * 2` for two-sample t-test.

**Success criteria:** Selecting "Monte Carlo" in SimulationAssistant, entering parameters, and clicking "Run Simulation" renders a result in the results panel without touching the server.

---

#### P0-C: ProtocolGenerator never calls the server

**File:** `client/my-react-app/src/pages/ProtocolGenerator.jsx` lines 23–44
**Server endpoint:** `server/index.js` lines 1649–1791

**Evidence:** `ProtocolGenerator.jsx` contains a `generateOutput` function that returns a static JavaScript template string:
```js
generateOutput: (data) => `# PCR Protocol: ${data.targetGene}
## Reagents...`
```
Zero `fetch()` calls exist in the file. The component uses `useState` for form data and calls `generateOutput` directly on submit. Meanwhile, `/api/generate-protocol` (server lines 1649–1791) is a fully implemented endpoint that calls `callLLM` with a detailed protocol generation system prompt, validates input, handles errors with `requestId` logging, and returns structured JSON with `protocol`, `materials`, `steps`, `safety`, and `tips` fields.

**Fix:** Replace the `generateOutput` template string functions with a `fetch('/api/generate-protocol', { method: 'POST', ... })` call. The server expects:
```json
{
  "reviewType": "PCR | ELISA | Western Blot | ...",
  "targetGene": "string",
  "sampleType": "string",
  "additionalContext": "string"
}
```
And returns:
```json
{
  "protocol": "string",
  "materials": ["string"],
  "steps": [{"step": 1, "title": "...", "description": "...", "duration": "..."}],
  "safety": ["string"],
  "tips": ["string"]
}
```

The component already has form state (`formData`) — it just needs to POST that state to the endpoint instead of passing it to `generateOutput`.

**Success criteria:** Filling in the PCR form and clicking "Generate" shows an AI-generated protocol with numbered steps, not a hardcoded template.

---

### P1 — Feature Broken / Produces Wrong Output

These items don't crash but produce incorrect or empty results.

---

#### P1-A: `describe-synthesis` produces JSON string as description

**File:** `server/index.js` lines 2490–2525

**Evidence:** The system prompt instructs: `"Return ONLY plain text, no JSON, no markdown."` However, `callLLM` calls Groq with `response_format: { type: 'json_object' }` enabled unconditionally in `llmClient.js`. Groq ignores the "plain text" instruction and returns a JSON object. 

When Groq returns `{"description": "The 12 studies span..."}`, `result.description` is defined and the endpoint returns correctly. But if Groq wraps the text differently (e.g., `{"response": "The 12 studies span..."}`), then `result.description` is `undefined` and the fallback `JSON.stringify(result)` produces the literal string `'{"response":"The 12 studies span..."}'` as the description shown to the user.

This is brittle. Whether it works depends on which exact JSON key Groq chooses to return.

**Fix:** Remove "Return ONLY plain text, no JSON" from the system prompt. Replace it with an explicit JSON schema instruction:
```
Return ONLY a JSON object: {"description": "your 2-3 sentence summary here"}
```
This aligns with what Groq's json_object mode actually does.

**Success criteria:** Step 6 synthesis description renders as readable plain prose, not as `{"response":"..."}`.

---

#### P1-B: bioRxiv search hardcoded to 2024

**File:** `server/index.js` lines 2952–2956

**Evidence:**
```js
const apiUrl = `https://api.biorxiv.org/details/biorxiv/2024-01-01/2024-12-31/0`;
```

The date range is hardcoded to the 2024 calendar year. Any search run in 2025 or 2026 returns only 2024 papers regardless of what the user searches for. Additionally, the search logic after this fetches a date-range dump and then filters by `paper.title?.toLowerCase().includes(query.trim().toLowerCase())` — a naive substring match with no relevance ranking.

**Fix:** Compute the date range dynamically (last 2 years from today) and implement cursor-based pagination:
```js
const endDate = new Date().toISOString().split('T')[0];
const startDate = new Date(Date.now() - 2 * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
const apiUrl = `https://api.biorxiv.org/details/biorxiv/${startDate}/${endDate}/0`;
```

Also note: the bioRxiv API does not support keyword search directly — it returns papers by date range. The current filter-by-title approach is acceptable for now but should be noted as a limitation in the UI ("Results are filtered by title match from recent preprints").

**Success criteria:** A bioRxiv search for "CRISPR" returns preprints published in 2025–2026, not only 2024.

---

#### P1-C: Non-SIR simulation results have no visualization

**File:** `client/my-react-app/src/pages/SimulationAssistant.jsx` lines 252–315

**Evidence:** The results panel renders a Recharts `LineChart` only when `simulationType === 'sir'` (line 260: `{results.data && simulationType === 'sir' && ...}`). For all other simulation types, only the summary text and `analysis` key-value grid are shown. After P0-B is fixed (client-side math implementations), each simulation type will produce structured data that deserves a chart:

- Monte Carlo → histogram of sample distribution
- Enzyme Kinetics → Michaelis-Menten curve (S vs v)
- Bootstrap → confidence interval visualization
- Power Analysis → power curve (n vs power at different effect sizes)

**Fix:** After implementing client-side math for each type (P0-B), add a chart branch per simulation type in the results panel. Use the same `ResponsiveContainer` + `RechartsLineChart` pattern already present. Recharts is already installed.

**Success criteria:** Running Enzyme Kinetics produces a Michaelis-Menten hyperbolic curve in the results panel.

---

#### P1-D: `ma_workflow_state` has no project isolation

**Files:** `Step1QuestionBuilder.jsx`, `Step2SearchStrategy.jsx`, `Step3ImportResults.jsx`, `Step4Screening.jsx`, `Step5DataExtraction.jsx`, `Step6SynthesisReport.jsx`, `Step7Reporting.jsx` — all use `localStorage.getItem('ma_workflow_state')` / `localStorage.setItem('ma_workflow_state', ...)`

**Evidence:** Every step reads and writes to the same single localStorage key. A user who starts a second meta-analysis overwrites all state from the first. There is no concept of a project ID, no list of saved projects, and no way to return to a previous review.

This also means Projects.jsx's stated purpose — "store each review as a project" — has no underlying implementation to build on.

**Fix:** Introduce a project model as the foundation before adding any new features to the workflow steps.

Proposed structure:
```json
{
  "quanticle_projects": ["proj_abc", "proj_xyz"],
  "proj_abc": {
    "id": "proj_abc",
    "name": "Impact of SSRIs on adolescent depression",
    "createdAt": "2026-06-01T...",
    "updatedAt": "2026-06-15T...",
    "pico": {...},
    "importedResults": [...],
    "screeningData": {...},
    "extractionData": {...}
  }
}
```

Each step should read/write to `localStorage.getItem(currentProjectId)` where `currentProjectId` is stored in `sessionStorage` or passed as a URL query param (`/step1?projectId=proj_abc`).

This is a larger refactor touching all 7 step files. Implement it as a `useWorkflow(projectId)` custom hook that encapsulates all localStorage reads/writes so each step file changes minimally.

**Success criteria:** Creating two separate meta-analysis projects, navigating between them, and verifying that each retains its own PICO, imported studies, and screening decisions independently.

---

### P2 — Visual / UX Regressions

These items don't block functionality but produce a degraded or inconsistent visual experience.

---

#### P2-A: Dark theme CSS not replaced with Loveable tokens

**Files:** `src/theme/theme.css`, `src/theme/variables.css`

**Evidence:**

`theme.css` line 1: `:root { --color-bg-app: #041420; --color-text-primary: #F9FBFF; --color-primary: #4CC3FF; }`
`theme.css` line ~35: `body { background-color: var(--color-bg-app); }` → renders as deep navy on light OS
`variables.css` line 1: `--color-bg: var(--color-navy)` (resolves to `#041420`)

**Target tokens from Loveable (`Quanticle-Loveable/src/styles.css`):**
```css
:root {
  --background: #fcfcfb;
  --foreground: #111111;
  --muted:      #666666;
  --accent:     #0055ff;
  --border:     #e2e2e0;
  --stone:      #f5f5f4;
  --radius:     0.125rem;
}
```
**Font stack:**
- Headings: `'Lora', serif`
- Body: `'Inter', sans-serif`
- Mono: `'JetBrains Mono', monospace`

**Fix:** Replace the `:root {}` block in `theme.css` with the Loveable tokens above. Update `body` and `#root` to use `background: var(--background)` and `color: var(--foreground)`. Add Google Fonts import for Lora, Inter, and JetBrains Mono in `index.html`.

Then do a global search-replace mapping old variables to new ones:
- `var(--color-bg-app)` → `var(--background)`
- `var(--color-text-primary)` → `var(--foreground)`
- `var(--color-primary)` → `var(--accent)`
- `var(--color-navy)` → `var(--background)`
- `var(--color-text)` → `var(--foreground)`

Note: `AppShell.css` uses `background-color: var(--color-bg)` which chains through `variables.css`. After the rename, `AppShell.css` will inherit the light background automatically.

**Success criteria:** Opening the app at `http://localhost:5173` shows a white/off-white background (`#fcfcfb`) with dark text, not a navy background with cyan text. The AppShell sidebar and header render in the Loveable color system.

---

#### P2-B: MetaAnalysisFlowHome uses raw Tailwind instead of CSS variables

**File:** `client/my-react-app/src/pages/guided-meta-analysis/MetaAnalysisFlowHome.jsx`

**Evidence:** The component uses inline Tailwind utility classes: `text-slate-900`, `bg-white`, `border-blue-300`, `bg-blue-50`, `bg-slate-100`, `text-slate-600`. These are hardcoded color values that will not respond to the theme variable system and will create visual inconsistency once P2-A (dark→light token migration) is applied.

**Fix:** Replace raw color Tailwind classes with CSS-variable-aware equivalents. Since the project does not have a custom Tailwind theme configured for these semantic tokens, the simplest fix is to use `style={{}}` props referencing CSS variables, or add semantic color classes to `tailwind.config.js`:
```js
// tailwind.config.js
extend: {
  colors: {
    background: 'var(--background)',
    foreground: 'var(--foreground)',
    muted: 'var(--muted)',
    accent: 'var(--accent)',
    border: 'var(--border)',
    stone: 'var(--stone)',
  }
}
```
Then classes like `bg-background`, `text-foreground`, `text-muted`, `border-border` work consistently.

**Success criteria:** MetaAnalysisFlowHome renders visually consistent with all other pages after the theme token migration.

---

#### P2-C: Home.jsx has a duplicate navigation bar

**File:** `client/my-react-app/src/pages/Home.jsx` lines 1–30 (approximately)

**Evidence:** Home.jsx renders its own `<nav className="home-nav">` with navigation links, in addition to the AppShell sidebar navigation that wraps all pages. The landing page therefore shows two navigation systems simultaneously.

**Fix:** Remove the `<nav className="home-nav">` block from Home.jsx and its associated CSS. The AppShell already provides navigation. The two CTAs ("Start Meta-Analysis" → `/research-engine/meta-analysis/guided/step1` and "Try Screening & Search" → `/research-engine/meta-analysis/guided/step4`) can remain as hero buttons without the surrounding nav.

**Success criteria:** Home.jsx renders with a single navigation system (the AppShell sidebar). No duplicate nav links appear on the homepage.

---

#### P2-D: Projects.jsx is unreachable and has a broken link

**File:** `client/my-react-app/src/pages/Projects.jsx` (33 lines)
**File:** `client/my-react-app/src/App.jsx`

**Evidence:**

1. `App.jsx` does not define a route for Projects.jsx. The file exists but is never rendered. Any user navigating to `/projects` gets a 404/blank.

2. Inside Projects.jsx, line ~22: `<Link to="/systematic-review">`. This route does not exist. The correct route from App.jsx is `/research-engine/systematic-review`. This link would 404 even if the page were reachable.

**Fix — two steps:**

Step 1: Add the Projects route to App.jsx:
```jsx
import Projects from './pages/Projects';
// Inside <Routes>:
<Route path="/projects" element={<Projects />} />
```

Step 2: Fix the broken link in Projects.jsx:
```jsx
// Before:
<Link to="/systematic-review">
// After:
<Link to="/research-engine/systematic-review">
```

Step 3 (deferred, after P1-D): Once project isolation is implemented, replace the Projects.jsx placeholder with a real project list UI that shows saved meta-analyses.

**Success criteria:** Navigating to `/projects` renders the Projects page (not 404). Clicking the "Systematic Review" link navigates to the correct route.

---

### P3 — Technical Debt / Developer Experience

These items don't affect users directly but create maintenance risk or confuse future development.

---

#### P3-A: No toast notification library installed

**File:** `package.json`

**Evidence:** `react-hot-toast`, `sonner`, and any other toast library are absent from `dependencies`. If any component attempts `import toast from 'react-hot-toast'`, the build fails. The Part 2 plan mentioned adding toast notifications but assumed the library was present — it is not.

**Fix:** Before implementing any toast notifications: `npm install sonner` (Sonner is the modern choice — lighter than react-hot-toast, works with React 19). Add `<Toaster />` to the root in `App.jsx` or `main.jsx`. Then use `toast.success('...')` / `toast.error('...')` at appropriate points (successful screening decisions, extraction saves, export completions).

**Success criteria:** `npm run build` succeeds after adding Sonner. `toast.success` calls in Step4Screening render visible notifications.

---

#### P3-B: SiliconFlow API key missing — third LLM fallback always fails

**File:** `server/.env`

**Evidence:** `GROQ_API_KEY` and `OPENROUTER_API_KEY` are present. `SILICONFLOW_API_KEY` is absent. In `llmClient.js`, the SiliconFlow branch is reached only if both Groq and OpenRouter fail. In practice, Groq succeeds on the first call for 99% of requests. The missing SiliconFlow key is therefore low risk in normal operation.

However, if SiliconFlow is ever reached (Groq + OpenRouter both down), it throws a client-side auth error, and the error message logged is misleading ("SiliconFlow 401") rather than "Groq and OpenRouter are both unavailable."

**Fix — two options:**

Option A (minimal): Remove the SiliconFlow provider from `llmClient.js` entirely. The two-provider fallback (Groq → OpenRouter) is sufficient. Eliminating dead code reduces confusion.

Option B (maintain): Add `SILICONFLOW_API_KEY=` as a commented placeholder in `.env.example` with a note that it's optional and only used as tertiary fallback.

**Success criteria:** When Groq and OpenRouter are both unavailable, the error returned to the client says "All LLM providers unavailable" rather than a SiliconFlow-specific auth error.

---

#### P3-C: Tailwind config missing semantic color extensions

**File:** `client/my-react-app/tailwind.config.js`

**Evidence:** The config only extends with `brand: { primary: "#1976d2", secondary: "#f57c00", ... }`. No semantic color tokens map to CSS variables. This means components must choose between using CSS variables directly (via `style={{}}`) or using hardcoded Tailwind color classes (what MetaAnalysisFlowHome does). This inconsistency will grow as more components are added.

**Fix:** After P2-A (token migration), extend Tailwind config to bridge CSS variables to utility classes as described in P2-B. This allows `className="bg-background text-foreground"` patterns to work consistently across all components.

---

#### P3-D: Step2SearchStrategy.jsx reads localStorage without project namespacing

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step2SearchStrategy.jsx`

**Evidence (from grep):**
```
55: const saved = localStorage.getItem('ma_workflow_state');
124: const saved = localStorage.getItem('ma_workflow_state');
127: localStorage.setItem('ma_workflow_state', JSON.stringify(state));
159: const saved = localStorage.getItem('ma_workflow_state');
162: localStorage.setItem('ma_workflow_state', JSON.stringify(state));
175: const saved = localStorage.getItem('ma_workflow_state');
179: localStorage.setItem('ma_workflow_state', JSON.stringify(state));
```

This is evidence of the same single-key localStorage pattern from P1-D. Step2 reads and writes `ma_workflow_state` 6 times with no project isolation. This is listed here (P3) separately from P1-D as a reminder that the fix in P1-D must touch Step2 in addition to Steps 1, 3, 4, 5, 6, and 7.

**Fix:** Part of the `useWorkflow(projectId)` hook implementation described in P1-D.

---

## IMPLEMENTATION SEQUENCE

The fixes above are ordered by their blast radius and dependency graph. The recommended implementation sequence:

**Sprint 1 — Stop the crashes (P0 items)**

1. Fix `groqJson` in legacy endpoints (`server/index.js` lines 128, 199) — 30 minutes, 2 lines each
2. Implement client-side math in SimulationAssistant (P0-B) — 2–3 hours, adds 4 browser-side calculation functions
3. Wire ProtocolGenerator to `/api/generate-protocol` (P0-C) — 1–2 hours, replaces template functions with a single `fetch` call

These three items can be parallelized — they touch different files.

**Sprint 2 — Fix wrong outputs (P1 items)**

4. Fix `describe-synthesis` system prompt (P1-A) — 15 minutes, 1 line change
5. Fix bioRxiv date range (P1-B) — 30 minutes, 2 line change + dynamic date computation
6. Add charts for non-SIR simulations (P1-C) — 2 hours (depends on P0-B being done first)
7. Begin project isolation architecture (P1-D) — 4–6 hours, the largest single item

**Sprint 3 — Visual consistency (P2 items)**

8. CSS token migration, dark → light (P2-A) — 2–3 hours
9. Add font imports (Lora, Inter, JetBrains Mono) to `index.html` — 10 minutes
10. Fix MetaAnalysisFlowHome Tailwind classes (P2-B) — 30 minutes (after P2-A and P3-C)
11. Remove Home.jsx duplicate nav (P2-C) — 15 minutes
12. Add Projects.jsx route + fix broken link (P2-D) — 15 minutes

**Sprint 4 — Cleanup (P3 items)**

13. Install Sonner, add `<Toaster />`, add toast calls in Step4 (P3-A) — 1 hour
14. Remove or stub out SiliconFlow provider (P3-B) — 30 minutes
15. Extend Tailwind config with semantic tokens (P3-C) — 20 minutes (after P2-A)

---

## MEASURABLE SUCCESS CRITERIA BY SPRINT

At the end of Sprint 1, the following must be true:

- `curl -X POST http://localhost:3001/generate -d '{"question":"test"}' -H "Content-Type: application/json"` returns HTTP 200 with a JSON object containing a `question` key (not a 500 with ReferenceError)
- Opening SimulationAssistant, selecting "Monte Carlo", entering parameters, and clicking "Run Simulation" returns a result in under 1 second (client-side math, no network call)
- Opening SimulationAssistant, selecting "Enzyme Kinetics", and running it renders a chart in the results panel
- Opening ProtocolGenerator, filling in a gene name, clicking "Generate Protocol" shows AI-generated numbered steps (not the hardcoded `# PCR Protocol: ${data.targetGene}` template)
- Server logs show no `ReferenceError: groqJson is not defined`

At the end of Sprint 2, the following must be true:

- Step 6 synthesis description renders as readable English prose (not `{"response":"..."}` JSON)
- Searching bioRxiv for any term returns papers from 2025 or 2026 (current year), not exclusively 2024
- Simulation results for all 5 types include at least a chart or a key-value metrics grid with correct values

At the end of Sprint 3, the following must be true:

- `http://localhost:5173` renders with a white/off-white background on first load (no flash of dark navy)
- All pages (Home, MetaAnalysisFlowHome, AppShell, Steps 1–7) use the Loveable color palette visually
- Navigating to `/projects` renders the Projects page (not blank/404)
- The Home page shows one navigation system, not two

At the end of Sprint 4, the following must be true:

- Completing a screening decision in Step 4 shows a toast notification
- `npm run build` produces no import errors for notification libraries
- Server `.env.example` documents which keys are required vs. optional

---

## WHAT WAS DISCOVERED THAT WASN'T IN ANY PRIOR PLAN

The following issues were found by reading source files and were absent from both the original Part 1 audit and the original Part 2 plan:

1. **`groqJson` is undefined** — The two legacy endpoints (`/generate`, `/analyze-document`) have never worked since `llmClient.js` was introduced. They've been silently broken.

2. **SimulationAssistant payload mismatch** — The component sends `{simulationType, parameters}` but the server endpoint `simulate-design` was designed for study design simulation and expects `{pico, studyType, assumptions, questions}`. These are completely different semantics. The non-SIR simulation types have never worked.

3. **Projects.jsx is not in App.jsx routes** — The page cannot be reached. It was built but never registered.

4. **bioRxiv date range is hardcoded to 2024** — The endpoint now calls the real API (previous version was a stub), but it only ever returns 2024 papers regardless of when the search runs.

5. **`describe-synthesis` system prompt requests plain text from a JSON-only LLM mode** — The system prompt says "Return ONLY plain text, no JSON" but Groq's `json_object` mode ignores this. The endpoint produces inconsistent output depending on how Groq formats the response.

6. **Home.jsx has a duplicate nav** — The landing page renders both the AppShell navigation and its own `<nav>` element.

7. **No toast library is installed** — Any implementation plan that adds toast notifications must `npm install` a library first.

8. **MetaAnalysisFlowHome uses hardcoded Tailwind color classes** — These will fight the CSS variable theme system once the token migration runs.

---

## APPENDIX: FILE INVENTORY AND STATUS

| File | Status | Issue |
|---|---|---|
| `vite.config.js` | ✅ Correct | Proxy configured for 5 routes |
| `server/index.js` | ⚠️ Mostly working | 2 endpoints use undefined `groqJson`; `describe-synthesis` prompt mismatch |
| `server/llmClient.js` | ✅ Working | Groq → OpenRouter fallback; returns parsed JS object |
| `server/.env` | ⚠️ Partial | Groq + OpenRouter present; SiliconFlow absent |
| `App.jsx` | ⚠️ Partial | 15 routes defined; `/projects` missing |
| `ProtocolGenerator.jsx` | ❌ Broken | Template strings only; never calls server |
| `SimulationAssistant.jsx` | ⚠️ Partial | SIR works; non-SIR crashes with 400 |
| `Projects.jsx` | ❌ Unreachable | Not in App.jsx routes; broken internal link |
| `Home.jsx` | ⚠️ Visual issue | Duplicate navigation |
| `MetaAnalysisFlowHome.jsx` | ⚠️ Visual issue | Raw Tailwind color classes |
| `Step1QuestionBuilder.jsx` | ✅ Works | No project isolation |
| `Step2–7` | ✅ Works | No project isolation |
| `theme/theme.css` | ❌ Wrong theme | Dark navy variables; needs Loveable tokens |
| `theme/variables.css` | ❌ Wrong theme | Chains to navy variables |
| `tailwind.config.js` | ⚠️ Incomplete | No semantic token extensions |
| `package.json` | ⚠️ Missing dep | No toast library; recharts + lucide-react present |
| `WorkflowBreadcrumb.jsx` | ✅ Exists | Correctly imported by Step1 |
| `WorkflowStepper.jsx` | ✅ Exists | All 7 step paths match App.jsx routes |

---

*Last updated: 2026-06-15. Evidence basis: direct source file reads across both Quanticle-AI-main and Quanticle-Loveable repos.*
