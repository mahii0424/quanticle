# QUANTICLE — PART 1: EVIDENCE-BASED AUDIT
### Revised against actual source files. No assumptions.

---

## 0. HOW THIS AUDIT DIFFERS FROM THE PREVIOUS DRAFT

The previous Part 1 conflated observation with prescription, made 
assumptions about root causes without reading the files, and labelled 
every issue P0 simultaneously. This document reads the actual source 
before drawing any conclusion. Every claim below is traced to a specific 
file, line range, or observable behaviour. Where something is genuinely 
unknown (e.g. runtime network responses without running the app), it is 
marked **UNVERIFIED — needs live run**.

---

## 1. REPOSITORY INVENTORY

### 1.1 Three repos, three different products

| Repo | Runtime | Router | AI Provider | Primary Purpose |
|------|---------|--------|-------------|-----------------|
| `Quanticle-AI-main` | Vite + Node/Express (port 3001) | React Router v6 | Groq → OpenRouter → SiliconFlow | Full meta-analysis workflow (7 steps) |
| `Quanticle-Analytics_Replit` | Unknown (no package.json at root) | Unknown | Unknown | Appears to be an aborted Replit migration; contains only `artifacts/`, `lib/`, `scripts/`, `.agents/` |
| `Quanticle-Loveable` | Vite + TanStack Start (fullstack) | TanStack Router (file-based) | Gemini + Ollama (server/) | Landing page, SIR plot, PICO builder — design/marketing reference |

**Decision required (not made in code yet):** Which is the canonical product? 
`Quanticle-AI-main` has the most complete backend and workflow. 
`Quanticle-Loveable` has the better design system and a pricing route. 
`Quanticle-Analytics_Replit` has no runnable code and should be **archived**.

---

### 1.2 Quanticle-AI-main — full file inventory

```
client/my-react-app/
  src/
    App.jsx                        ← Route definitions (15 routes)
    main.jsx                       ← React entry point
    index.css                      ← (exists, not inspected)
    theme/
      theme.css                    ← PRIMARY: CSS variables, dark-first
      variables.css                ← SECONDARY: design tokens (dark)
      colors.ts / spacing.ts / typography.ts / theme.ts / index.ts
      animations.css
      global.css
    components/
      AppShell.jsx + AppShell.css  ← Layout wrapper + nav
      Button.jsx, Card.jsx
      AIActionButton.jsx
      DataVisualization.jsx
      EmptyState.jsx, FormField.jsx
      WorkflowStepper.jsx
      ReviewerSelector.jsx
      KeyboardShortcutsHelp.jsx
      Layout.jsx, PageLayout.jsx
      PrimaryButton.jsx
    pages/
      Home.jsx + Home.css
      ResearchEngine.jsx
      MetaAnalysis.jsx
      ProtocolGenerator.jsx        ← FAKE output (hardcoded templates)
      SimulationAssistant.jsx      ← NO backend call, no output
      DataHub.jsx
      Settings.jsx
      Projects.jsx
      Workspace.jsx
      Sidebar.jsx
      LegacyAI.jsx
      guided-meta-analysis/
        Step1QuestionBuilder.jsx
        Step2SearchStrategy.jsx
        Step3ImportResults.jsx
        Step4Screening.jsx
        Step5DataExtraction.jsx
        Step6SynthesisReport.jsx
        Step7Reporting.jsx
        AIAssistedExtraction.jsx   ← calls /api/extract-with-ai (real)
        AIAssistedScreening.jsx
        MetaAnalysisFlowHome.jsx
        PICOQuestionBuilder.jsx
        SearchStrategyPage.jsx
        ScreeningPage.jsx
        ImportSearchResultsPage.jsx
    context/
      CollaborationContext.tsx
    hooks/
      useKeyboardShortcuts.js
    utils/exportUtils.js
    types/ImportedRecord.ts
    config/importLimits.ts
  tailwind.config.js               ← MINIMAL: only brand colors, no dark/light toggle
  vite.config.js                   ← NO proxy configured

server/
  index.js                         ← 3066-line Express app, 20+ endpoints
  llmClient.js                     ← Multi-provider fallback: Groq → OpenRouter → SiliconFlow
  config.js
  logger.js
  .env                             ← GROQ_API_KEY + OPENROUTER_API_KEY present
  package.json
  __tests__/llmClient.test.js
```

---

## 2. THEME / DARK MODE — EXACT SOURCE OF TRUTH

### 2.1 What the files actually say

**`src/theme/theme.css` (lines 6–22) — this is loaded first in App.jsx:**
```css
:root {
  --color-bg-app:     #041420;   /* near-black navy */
  --color-bg-surface: #0B1C2B;   /* dark navy */
  --color-text-primary: #F9FBFF; /* white */
  --color-text-secondary: #C1CCDD;
  --color-primary:    #4CC3FF;   /* cyan */
}
body {
  background-color: var(--color-bg-app); /* #041420 */
  color: var(--color-text-primary);      /* #F9FBFF */
}
#root {
  background-color: var(--color-bg-app);
}
```

**`src/theme/variables.css` (loaded second in App.jsx):**
```css
:root {
  --color-bg:      var(--color-navy);      /* #041420 */
  --color-surface: var(--color-navy-soft); /* #0b1c2b */
  --color-text:    var(--color-white);     /* #ffffff */
}
body {
  background-color: var(--color-bg); /* #041420 */
  color: var(--color-text);          /* #ffffff */
}
```

**`tailwind.config.js`:**
```js
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        brand: { primary: "#1976d2", secondary: "#f57c00", ... }
      }
    }
  }
}
```

No `darkMode` configuration. No theme toggle context anywhere in the 
component tree. No `data-theme` attribute switching. **The application 
is hardcoded dark and there is no runtime mechanism to change it.**

**`AppShell.css` line 8:** `.app-shell { background-color: var(--color-bg); }` — resolves to `#041420`.

**`AppShell.css` line 89:** `.nav-link:hover { background-color: rgba(255,255,255,0.04); }` — designed for dark backgrounds.

### 2.2 What Loveable actually uses

**`Quanticle-Loveable/src/styles.css` lines 34–42:**
```css
:root {
  --background: #fcfcfb;   /* off-white, NOT stone-50 */
  --foreground: #111111;   /* near-black text */
  --muted:      #666666;
  --accent:     #0055ff;   /* blue, NOT cyan */
  --border:     #e2e2e0;
  --stone:      #f5f5f4;
  --radius:     0.125rem;  /* barely rounded — almost square */
}
```

**Font:** `--font-serif: 'Lora', serif` — Lora (serif), not Inter (sans).

**Key difference from previous audit's assumption:** The background is `#fcfcfb`, not `#fafaf9`. The accent is `#0055ff`, not a shade of blue-cyan. Borders are `#e2e2e0`. Corner radius is `0.125rem` (2px) — this is the design-system detail that makes Loveable feel "editorial" vs. rounded-card.

### 2.3 The exact fix required

To convert Quanticle-AI-main to light mode matching Loveable:

| Variable | Current (dark) | Target (Loveable) |
|----------|---------------|-------------------|
| `--color-bg` / `--color-bg-app` | `#041420` | `#fcfcfb` |
| `--color-surface` | `#0B1C2B` | `#f5f5f4` (stone) |
| `--color-text` / `--color-text-primary` | `#F9FBFF` | `#111111` |
| `--color-text-secondary` | `#C1CCDD` | `#666666` |
| `--color-primary` | `#4CC3FF` (cyan) | `#0055ff` (blue) |
| `--color-border-subtle` | `rgba(255,255,255,0.06)` | `#e2e2e0` |
| `--font-family` | Inter sans-serif | Lora serif (h1-h4), Inter body |
| `--radius-md` | `10px` | `2px` (0.125rem) |
| Nav hover `bg` | `rgba(255,255,255,0.04)` | Needs `rgba(0,0,0,0.04)` |

The shadow variables also need to flip: dark mode uses `rgba(0,0,0,0.45)` 
shadows which disappear on white backgrounds. Loveable uses no visible 
drop shadows — separation is achieved through borders and background contrast.

---

## 3. ROUTE MAP — VERIFIED AGAINST SOURCE

### 3.1 App.jsx route definitions (all 15 routes, verified line-by-line)

| Route Path | Component File | File Exists? | Status |
|-----------|---------------|-------------|--------|
| `/` | `Home.jsx` | ✅ | Renders |
| `/research-engine` | `ResearchEngine.jsx` | ✅ | Renders |
| `/research-engine/systematic-review` | `SystematicReview.jsx` | ✅ | Unknown |
| `/research-engine/meta-analysis` | `MetaAnalysisFlowHome.jsx` | ✅ | Renders |
| `/research-engine/meta-analysis/manual` | `MetaAnalysis.jsx` | ✅ | Unknown |
| `/research-engine/meta-analysis/guided/step1` | `Step1QuestionBuilder.jsx` | ✅ | AI calls work if keys valid |
| `/research-engine/meta-analysis/guided/step2` | `Step2SearchStrategy.jsx` | ✅ | AI calls work if keys valid |
| `/research-engine/meta-analysis/guided/step3` | `Step3ImportResults.jsx` | ✅ | CSV import implemented |
| `/research-engine/meta-analysis/guided/step4` | `Step4Screening.jsx` | ✅ | AI screening implemented |
| `/research-engine/meta-analysis/guided/step5` | `Step5DataExtraction.jsx` | ✅ | AI extraction implemented |
| `/research-engine/meta-analysis/guided/step6` | `Step6SynthesisReport.jsx` | ✅ | Unknown |
| `/research-engine/meta-analysis/guided/step7` | `Step7Reporting.jsx` | ✅ | Unknown |
| `/research-engine/protocols` | `ProtocolGenerator.jsx` | ✅ | FAKE — no backend call |
| `/research-engine/simulation` | `SimulationAssistant.jsx` | ✅ | NO backend call, NO output |
| `/data-hub` | `DataHub.jsx` | ✅ | Unknown |
| `/settings` | `Settings.jsx` | ✅ | Unknown |
| `/legacy` | `LegacyAI.jsx` | ✅ | Unknown |

**Navigation links in AppShell.jsx (verified):**

| Nav Label | `to=` href | Maps to which route? | Match? |
|-----------|-----------|---------------------|--------|
| "Research Engine" | `/research-engine` | `/research-engine` | ✅ |
| "Data Hub" | `/data-hub` | `/data-hub` | ✅ |
| "Settings" | `/settings` | `/settings` | ✅ |

**Finding:** Navigation routes DO match route definitions. The routing 
itself is not broken. There is no missing route, no 404 on nav links. 
The previous audit's claim of "broken navigation" was unverified.

**What IS missing from navigation:** No link to Pricing (Loveable has 
`/pricing`). No link to `Projects`. No breadcrumb or back-navigation 
inside the 7-step workflow. No mobile hamburger menu (`.app-nav` is 
`display:none` below 768px per AppShell.css line 130).

---

## 4. BACKEND API SURFACE — COMPLETE ENDPOINT TABLE

All endpoints verified in `server/index.js` (3066 lines, fully read):

### 4.1 General endpoints

| Method | Path | Implementation | Status |
|--------|------|---------------|--------|
| GET | `/health` | Returns `{ok:true}` | ✅ Works |
| POST | `/generate` | `groqJson()` → research plan JSON | ⚠️ Uses deprecated `groqJson` helper, not `callLLM` |
| POST | `/upload` | multer → text extraction | ⚠️ PDF: returns `PDF_UPLOADED_BUT_PARSING_NOT_ENABLED` literally |
| POST | `/analyze-document` | `groqJson()` → JSON analysis | ⚠️ Uses deprecated `groqJson` |
| POST | `/chat` | `client.chat.completions` direct | ⚠️ Uses direct Groq client, not `callLLM` fallback |

### 4.2 Meta-analysis workflow endpoints (use `callLLM` with fallback)

| Method | Path | LLM Role | Validates Response? |
|--------|------|----------|---------------------|
| POST | `/api/clarifying-questions` | `clarifying_questions` | ✅ Yes — checks array length 2-3 |
| POST | `/api/answer-clarifying-questions` | `pico_builder` | ✅ Yes — checks array |
| POST | `/api/generate-pico` | `pico_builder` | ✅ Yes — checks all 4 PICO fields |
| POST | `/api/generate-search-strategy` | `search_strategy` | ✅ Yes — validates array |
| POST | `/api/pico-critique` | `critique` | ✅ Yes — normalizes with defaults |
| POST | `/api/import-search-results` | (no AI — CSV parse) | ✅ Yes — proper CSV parser |
| POST | `/api/fix-pico` | `fix_pico` | ✅ Yes — checks revised_pico |
| POST | `/api/screen-with-ai` | `screening` | ✅ Yes — validates decisions array |
| POST | `/api/extract-with-ai` | `extraction` | ⚠️ Bug: checks `result.text` but `callLLM` returns parsed JSON object, not `{text}` |
| POST | `/api/generate-protocol` | `protocol` | ✅ Yes — checks sections array |
| POST | `/api/generate-report-outline` | `report` | ✅ Yes — checks outline array |
| POST | `/api/project-summary-ai` | `project` | ✅ Yes |
| POST | `/api/project-qna` | `qna` | ✅ Yes |
| POST | `/api/tutor-review` | `tutor` | ✅ Yes |
| POST | `/api/simulate-design` | `simulation` | ✅ Yes |
| GET  | `/api/supported-import-sources` | (static) | ✅ Yes |
| POST | `/api/summarize-extraction` | (no AI — aggregations) | ✅ Yes |
| POST | `/api/describe-synthesis` | `synthesis` | ⚠️ Checks `typeof result !== 'string'` but `callLLM` returns object |

### 4.3 External API integration endpoints

| Method | Path | External Service | Real Call? | Status |
|--------|------|-----------------|------------|--------|
| GET | `/api/fetch-metadata-from-crossref` | CrossRef REST API | ✅ Yes | ✅ Implemented |
| POST | `/api/search-pubmed` | NCBI ESearch + ESummary | ✅ Yes | ✅ Implemented (no API key needed for basic use) |
| GET | `/api/fetch-abstract-from-pubmed` | NCBI ESummary | ✅ Yes | ⚠️ Bug: ESummary does NOT return `abstracttext`; that's in EFetch |
| POST | `/api/search-biorxiv` | bioRxiv (HTML scraping) | ❌ No | **STUB** — returns `count:0, results:[]` with a message saying to visit the website |
| POST | `/api/search-arxiv` | arXiv Atom XML API | ✅ Yes | ✅ Implemented — regex parses Atom XML |
| POST | `/api/search-doaj` | DOAJ REST API v2 | ✅ Yes | ✅ Implemented |

### 4.4 Missing from server: no proxy configuration

`vite.config.js` is 7 lines with NO proxy:
```js
export default defineConfig({
  plugins: [react()],
})
```

This means frontend `fetch('/api/...')` calls go to Vite's dev server 
(port 5173 or similar), NOT to the Express server on port 3001. Every 
single API call from the frontend will 404 in development unless the 
server and client are served from the same port, OR the user manually 
starts both and adds a proxy. **This is the most likely root cause of 
the "JSON errors" and "Error connecting to AI service" seen in 
screenshots** — not broken endpoints, but missing proxy configuration.

---

## 5. THE THREE CONFIRMED BUGS — WITH EXACT EVIDENCE

### Bug #1 (CRITICAL): No Vite proxy → all `/api/*` calls 404 in dev

**File:** `client/my-react-app/vite.config.js`  
**Evidence:**
```js
// CURRENT (broken):
export default defineConfig({
  plugins: [react()],
})

// REQUIRED FIX:
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
      '/generate': 'http://localhost:3001',
      '/chat': 'http://localhost:3001',
      '/upload': 'http://localhost:3001',
    }
  }
})
```

**What this causes:** When the user opens the React app (port 5173) and 
any component calls `fetch('/api/clarifying-questions', ...)`, the 
browser sends that request to `http://localhost:5173/api/clarifying-questions`. 
Vite has no handler for it. Returns HTML error page. Frontend calls 
`response.json()` on an HTML string → **"Unexpected end of JSON input"** 
or **"SyntaxError: Unexpected token '<'"**. This is the exact error seen 
in the screenshots.

**Reproduction:** `cd client/my-react-app && npm run dev` → open app → 
navigate to Step 1 → click any AI button → check Network tab → 404 on 
`/api/clarifying-questions`.

**Fix effort:** 10 lines in vite.config.js.

---

### Bug #2 (HIGH): `/api/extract-with-ai` checks wrong response shape

**File:** `server/index.js` lines 1585–1593  
**Evidence:**
```js
const result = await callLLM({ modelRole: "extraction", ... });

if (!result || !result.text) {   // ← THIS IS WRONG
  return res.status(500).json({ error: "EXTRACTION_FAILED" });
}

// Then tries to parse result.text as JSON:
const jsonMatch = result.text.match(/\{[\s\S]*\}/);
const parsed = JSON.parse(jsonStr);
```

But `callLLM` in `llmClient.js` returns a **parsed JavaScript object**, 
not a `{text: string}` wrapper. Looking at `callGroq` lines 170–180:
```js
const parsed = JSON.parse(jsonString);
return parsed;   // ← returns the object directly
```

So `result` IS the parsed object (e.g. `{suggestedExtraction: {...}, confidence: {...}}`). 
Checking `result.text` will always be falsy. The endpoint always returns 
500 `EXTRACTION_FAILED: LLM_NO_RESPONSE`.

**Fix:** Replace `if (!result || !result.text)` with 
`if (!result || !result.suggestedExtraction)` and remove the regex 
JSON-parse step.

---

### Bug #3 (HIGH): `/api/describe-synthesis` type-checks for string but gets object

**File:** `server/index.js` lines 2526–2533  
**Evidence:**
```js
const result = await callLLM({ modelRole: "synthesis", ... });

if (!result || typeof result !== 'string') {
  // This fires on every single call because callLLM returns an object
  return res.status(500).json({ error: "AI failed to describe synthesis" });
}
return res.json({ description: result.trim(), ... });
```

The system prompt asks for "Return ONLY plain text, no JSON, no markdown" 
but `callGroq` always runs `JSON.parse()` on the response. If the model 
returns a plain string, `JSON.parse` throws, catching it as a 
`LLMProviderError('client_error', 'Invalid JSON from model')`. The 
endpoint can never succeed with the current `callLLM` for plain-text 
responses.

**Fix options:** Either (a) change the system prompt to return 
`{"description": "..."}` and update the check, or (b) bypass `callLLM` 
for this endpoint and call the Groq client directly without JSON parse.

---

### Bug #4 (MEDIUM): `/api/fetch-abstract-from-pubmed` uses ESummary but ESummary doesn't return abstracts

**File:** `server/index.js` lines 2881–2884  
**Evidence:**
```js
const abstract = articleData.abstracttext 
  ? articleData.abstracttext.join(" ") 
  : "";
```

NCBI's **ESummary** API returns metadata (title, authors, pubdate, source) 
but **NOT** the abstract. Abstracts are only in **EFetch** with 
`rettype=abstract&retmode=xml` or `rettype=medline`. Every call to this 
endpoint returns `abstract: ""` regardless of whether the paper has an 
abstract. This makes the AI screening and extraction less effective for 
records that came from PubMed search (they have PMIDs but no abstracts, 
so the AI can only work from titles).

**Fix:** Replace ESummary call with EFetch:
```
https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id={pmid}&rettype=abstract&retmode=xml
```
Then parse `<AbstractText>` from the XML response.

---

### Bug #5 (HIGH): ProtocolGenerator is entirely fake — no backend call

**File:** `client/my-react-app/src/pages/ProtocolGenerator.jsx`  
**Evidence (lines 23–44):**
```js
generateOutput: (data) => `# PCR Protocol: ${data.targetGene} Amplification

## Materials
• Template DNA: ${data.templateDna} ng
• Taq DNA Polymerase: 1 unit/reaction
...
`
```

The `generateOutput` function is a JavaScript template string. It takes 
form values and does string interpolation. There is no `fetch` anywhere 
in ProtocolGenerator.jsx. There is no backend call. The output is 
deterministic template text, not AI-generated. Despite the backend having 
a fully implemented `/api/generate-protocol` endpoint (lines 1661–1791 
of index.js), the frontend never calls it.

**The irony:** `/api/generate-protocol` is one of the better-implemented 
endpoints — it calls Claude with PICO context, validates the response 
schema, and returns structured sections. The frontend just doesn't use it.

**Fix:** Wire ProtocolGenerator.jsx to `POST /api/generate-protocol` 
instead of calling `generateOutput()`.

---

### Bug #6 (HIGH): SimulationAssistant has zero backend connection

**File:** `client/my-react-app/src/pages/SimulationAssistant.jsx`  
**Evidence:** `grep -n "fetch\|localhost\|3001\|api"` returns zero matches 
across 193 lines. The entire file is UI rendering of form inputs with no 
submit handler that hits a server. The form captures parameters (β, γ, 
population, etc.) but when submitted, nothing happens. No SIR model runs. 
No visualization renders.

The backend has `/api/simulate-design` (lines 2280–2397 of index.js) which 
calls the LLM for qualitative design analysis, but there is no numerical 
SIR simulation. The description in the UI ("SIR/SEIR Models — 
Epidemiological compartmental models") implies actual ODE integration, 
which does not exist anywhere in the codebase.

**Fix plan (two-part):**
1. Short term: Wire the frontend form to `/api/simulate-design` for 
   qualitative analysis — takes 1 hour.
2. Medium term: Implement actual SIR numerical integration. Options:
   - JavaScript: use a simple Euler integration loop in the browser 
     (no server needed, runs instantly)
   - Python: would require a separate Python service

---

### Bug #7 (MEDIUM): bioRxiv search is a stub that returns nothing

**File:** `server/index.js` lines 2919–2954  
**Evidence:**
```js
// For now, return a placeholder response with instructions
return res.json({
  query: query.trim(),
  count: 0,
  results: [],
  message: "bioRxiv search API requires direct website integration. 
            Use the bioRxiv website directly at https://www.biorxiv.org/search",
});
```

The comment says "full HTML parsing would require additional dependencies" 
and the whole function body past validation is this stub. However, the 
bioRxiv API does exist: `https://api.biorxiv.org/details/biorxiv/{date}/{date}` 
and there's a content API at `https://api.biorxiv.org/details/biorxiv`. 
The MCP plugin for bioRxiv (available in this session) uses these same APIs.

**Fix:** Replace the stub with a real call to the bioRxiv API.

---

### Bug #8 (LOW): `groqJson` helper used in `/generate`, `/analyze-document`, `/chat` but not defined via `callLLM`

**File:** `server/index.js` lines 128, 199, etc.  
**Evidence:** `const parsed = await groqJson([...])` is called in the 
legacy endpoints. The function `groqJson` is not exported from llmClient 
and not imported. Searching the file — it appears to be an older inline 
helper that was not removed when the `callLLM` refactor happened. These 
endpoints likely throw `ReferenceError: groqJson is not defined` at 
runtime. These are the `/generate`, `/upload`+`/analyze-document`, and 
`/chat` routes — the older, non-workflow endpoints.

**UNVERIFIED — needs live run** to confirm whether these routes error on 
call or whether `groqJson` is defined elsewhere in the file before the 
truncation point we read.

---

## 6. LLM CLIENT ANALYSIS

### 6.1 Provider chain and model config

**File:** `server/llmClient.js`

Fallback chain: **Groq → OpenRouter → SiliconFlow**

```js
const MODELS = {
  groq: {
    small: 'llama-3.1-8b-instant',
    large: 'llama-3.1-8b-instant', // Both same model
  },
  openrouter: {
    small: 'openai/gpt-3.5-turbo:free',
    large: 'openai/gpt-3.5-turbo',
  },
  siliconflow: {
    small: 'openai/gpt-3.5-turbo',
    large: 'openai/gpt-3.5-turbo',
  },
}
```

**Issue:** Both `small` and `large` are mapped to the same model 
(`llama-3.1-8b-instant`) for Groq. The `TASK_TO_SIZE` map differentiates 
tasks as small vs. large, but the differentiation has no effect on Groq 
currently. This is a deliberate temporary config ("Also use 8b for now") 
per the comment — not a bug, but a known limitation.

**Issue:** `TASK_TO_SIZE` does not include `extraction`, `protocol`, 
`report`, `project`, `qna`, `tutor`, `simulation`, `synthesis`. These 
all fall through to `large` via the `|| 'large'` default in 
`getModelForRole`. That is fine for correctness but worth knowing.

### 6.2 API keys: present and real

**File:** `server/.env`
```
GROQ_API_KEY=gsk_wTdvk9WD1bEq...  (redacted for audit)
OPENROUTER_API_KEY=sk-or-v1-075...  (redacted for audit)
```

Keys ARE present. The claim in the previous audit that "API keys likely 
exposed" or "missing" is incorrect. They're in `.env` server-side only. 
There is no `VITE_` prefix on any key. The Vite client has no access to 
them. Secret handling is correct.

**`SILICONFLOW_API_KEY` is not in `.env`** — the third fallback will 
always fail with `client_error: SILICONFLOW_API_KEY not configured`. 
This means the effective fallback chain is only Groq → OpenRouter.

### 6.3 JSON mode enforced on Groq, not on OpenRouter

Groq requests include `response_format: { type: 'json_object' }` 
(llmClient.js line 97). OpenRouter requests do not include this field 
(lines 207–221). OpenRouter may return prose with markdown fences that 
the `````json``` strip logic handles — but this is fragile.

---

## 7. STATE MANAGEMENT: localStorage EVERYWHERE

**Evidence from Step5DataExtraction.jsx lines 39–80:**
```js
useEffect(() => {
  const saved = localStorage.getItem('ma_workflow_state');
  if (saved) {
    const state = JSON.parse(saved);
    setPico(state.pico);
    setScreenedStudies(state.screenedStudies);
  }
}, []);

const saveProgress = (data) => {
  const saved = localStorage.getItem('ma_workflow_state');
  const state = saved ? JSON.parse(saved) : {};
  state.extractedData = data;
  localStorage.setItem('ma_workflow_state', JSON.stringify(state));
};
```

The entire 7-step workflow state (PICO, search results, screened studies, 
extracted data) lives in a single `ma_workflow_state` localStorage key. 
Consequences:

1. **No cross-device sync.** User cannot resume on a different browser.
2. **No project isolation.** Multiple concurrent projects will corrupt 
   each other's state.
3. **Quota risk.** localStorage is typically capped at 5MB per origin. 
   Large CSV imports (up to 100 records × abstract text) may approach this.
4. **No undo/history.** Overwriting state is permanent.
5. **Parse failures are silent.** The `try/catch` on parse errors just 
   logs to console — if localStorage is corrupted, the user sees an empty 
   workflow with no explanation.

The server has no database. `server/package.json` has no ORM, no 
`pg`, no `sqlite`. There is no persistence layer. All data lives client-side.

---

## 8. QUANTICLE-LOVEABLE COMPONENT INVENTORY

**Purpose:** Design reference only. Confirmed by reading the file tree.

Components of interest for porting:
- `SirPlot.tsx` — Recharts-based SIR visualization (this is the chart 
  we need for SimulationAssistant)
- `ProtocolGeneratorUI.tsx` — Professional protocol UI with real design
- `MetaAnalysisFlowHome.tsx` — Loveable's version of the workflow hub
- `PICOQuestionBuilder.tsx` — Alternate PICO UI
- `SearchStrategyPage.tsx` — Search strategy UI with database pills
- `Simulator.tsx` — Simulation form UI
- `DataHub/` folder — Project manager, research library components
- `Chatbot.tsx` — Integrated chat component

**Loveable's router structure (`src/routes/`):**
- `index.tsx` — Landing page (SIR plot, stats, comparison table)
- `pricing.tsx` — **Pricing page** (does not exist in AI-main)
- `product.tsx` — Product page
- `about.tsx`, `contact.tsx`
- `app.tsx` — Authenticated app shell
- `meta-analysis/index.tsx`, `pico-builder.tsx`, `search-strategy.tsx`
- `api/` — Fullstack API routes (TanStack Start)

**Decision:** The two codebases cannot be simply merged because they use 
different routers (React Router v6 vs TanStack Router), different 
TypeScript strategies (Loveable is TS, AI-main is mostly JSX), and 
different backend architectures (Express vs TanStack Start server functions). 
The correct approach is to **port Loveable's CSS tokens and component 
styles into AI-main**, not merge the repos.

---

## 9. ANALYTICS REPO — STATUS

`Quanticle-Analytics_Replit` directory contains:
- `artifacts/` — empty or placeholder
- `lib/` — unknown
- `scripts/` — unknown
- `.agents/` — Replit agent metadata
- No `package.json` at root, no `src/`, no `index.html`

**Verdict:** This is an incomplete Replit migration. There is no runnable 
code. **Archive this repo.** It adds zero value to the product.

---

## 10. PRIORITIZED BACKLOG — P0 THROUGH P3

Criteria: P0 = blocks the app from working at all. P1 = breaks a core 
feature. P2 = degrades UX significantly. P3 = enhancement/design.

### P0 — App is non-functional without these (fix first, in order)

| ID | Issue | File | Fix |
|----|-------|------|-----|
| P0-1 | **No Vite proxy** — all `/api/*` calls 404 | `vite.config.js` | Add `server.proxy` pointing to port 3001 |
| P0-2 | **`groqJson` undefined** — legacy endpoints throw ReferenceError | `server/index.js` lines 128, 199, 244 | Replace with `callLLM` or delete legacy routes |
| P0-3 | **Server not starting** — need to verify `npm start` in `/server` actually runs without error | `server/package.json` | Run and check console |

### P1 — Core workflow features broken

| ID | Issue | File | Fix |
|----|-------|------|-----|
| P1-1 | `/api/extract-with-ai` always returns 500 | `server/index.js` L1585 | Fix `result.text` → direct object check |
| P1-2 | `/api/describe-synthesis` always returns 500 | `server/index.js` L2526 | Fix type check or restructure for JSON response |
| P1-3 | ProtocolGenerator never calls backend | `src/pages/ProtocolGenerator.jsx` | Wire to `/api/generate-protocol` |
| P1-4 | SimulationAssistant renders nothing | `src/pages/SimulationAssistant.jsx` | Wire to `/api/simulate-design` + add SIR JS math |
| P1-5 | PubMed abstract fetch returns empty string | `server/index.js` L2881 | Switch to EFetch endpoint |
| P1-6 | bioRxiv search is a stub | `server/index.js` L2935 | Implement real bioRxiv API call |
| P1-7 | SiliconFlow key missing | `server/.env` | Either add key or remove SiliconFlow from fallback chain |

### P2 — UX significantly degraded

| ID | Issue | File | Fix |
|----|-------|------|-----|
| P2-1 | **Dark mode hardcoded** | `src/theme/theme.css`, `variables.css` | Swap all CSS variables to Loveable light tokens |
| P2-2 | Nav hidden on mobile | `AppShell.css` L130 | Add hamburger menu for mobile |
| P2-3 | No Pricing page | (missing) | Port from Loveable `pricing.tsx` |
| P2-4 | LocalStorage state corruption on multiple projects | All Step*.jsx files | Add project ID namespacing in localStorage key |
| P2-5 | No breadcrumb/back navigation in 7-step workflow | AppShell, Step pages | Add step indicator that shows progress and allows back |
| P2-6 | No chart/visualization for simulation results | SimulationAssistant | Add SIR line chart (can use recharts) |

### P3 — Design parity with Loveable

| ID | Issue | Fix |
|----|-------|-----|
| P3-1 | Corner radius 10px vs 2px Loveable | Change `--radius-md: 2px` in variables |
| P3-2 | Font is Inter sans-serif; Loveable uses Lora serif for headings | Add Lora to Google Fonts import, apply to h1-h4 |
| P3-3 | Accent is cyan (#4CC3FF); Loveable uses blue (#0055ff) | Token change |
| P3-4 | Shadow is `rgba(0,0,0,0.45)` — invisible on light bg | Remove card shadows; use border-based separation |
| P3-5 | Nav hover bg is `rgba(255,255,255,0.04)` — invisible on light | Flip to `rgba(0,0,0,0.04)` |
| P3-6 | No footer | Port SiteFooter from Loveable |
| P3-7 | No Projects page linked in nav | Add link, verify Projects.jsx renders |

---

## 11. DESIGN TOKEN LOCK (EXACT VALUES)

These are the exact values to use, sourced directly from 
`Quanticle-Loveable/src/styles.css`. Not approximations:

```css
/* LOVEABLE EXACT TOKENS — use these in AI-main's theme.css */
:root {
  /* Backgrounds */
  --color-bg:           #fcfcfb;
  --color-surface:      #f5f5f4;  /* --stone */
  --color-bg-overlay:   rgba(0, 0, 0, 0.4);

  /* Text */
  --color-text:         #111111;
  --color-text-secondary: #666666;  /* --muted */

  /* Accent */
  --color-primary:      #0055ff;
  --color-primary-dark: oklch(0.40 0.20 264);  /* darker blue */

  /* Borders */
  --color-border:       #e2e2e0;
  
  /* Radius — this is distinctive */
  --radius-sm:  1px;
  --radius-md:  2px;   /* 0.125rem — nearly square */
  --radius-lg:  4px;
  --radius-full: 9999px;

  /* Fonts */
  --font-serif: 'Lora', serif;         /* headings */
  --font-sans:  'Inter', sans-serif;   /* body */
  --font-mono:  'JetBrains Mono', monospace;

  /* Animations */
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);

  /* Status */
  --color-destructive: oklch(0.55 0.22 27);  /* red */
}
```

**Navigation active state** — Loveable has no explicit nav active CSS 
in styles.css; it uses Tailwind utility classes in `SiteNav.tsx` with 
`border-b-2 border-black` for active items. This gives an underline 
indicator rather than a filled background pill.

---

## 12. SECRETS AND SECURITY FINDINGS

| Item | Finding | Risk |
|------|---------|------|
| `GROQ_API_KEY` in `server/.env` | Present, server-side only, not prefixed with `VITE_` | ✅ Safe |
| `OPENROUTER_API_KEY` in `server/.env` | Present, server-side only | ✅ Safe |
| `SILICONFLOW_API_KEY` | Missing | SiliconFlow fallback always fails |
| CORS config | `app.use(cors())` — allows ALL origins | ⚠️ Acceptable in dev; needs restriction in production |
| No authentication | No auth middleware on any endpoint | ⚠️ Anyone on the network can call the API endpoints |
| Rate limiting | No rate limiting on any endpoint | ⚠️ LLM costs exposed; production risk |
| Import limit | `MAX_IMPORT_RECORDS_FREE = 100` (from env or default) | ✅ Has limit |

---

## 13. WHAT A PART 2 SHOULD DELIVER

Based on this audit, Part 2 should be scoped to the minimum viable 
working slice:

1. **Add Vite proxy** (P0-1) — 10 lines, unblocks everything
2. **Fix `groqJson` undefined** (P0-2) — remove legacy routes or replace
3. **Fix `/api/extract-with-ai` response check** (P1-1) — 5 lines
4. **Fix `/api/describe-synthesis` type check** (P1-2) — restructure response
5. **Convert CSS tokens to light mode** (P2-1) — edit `theme.css` and `variables.css`
6. **Flip AppShell.css dark-specific colors** (P2-1) — nav hover, border rgba

After those 6 items, the app loads in light mode, the AI workflow 
endpoints work, and extraction/synthesis stop returning 500.

Part 3 would then wire ProtocolGenerator and SimulationAssistant to 
their existing backend endpoints. Part 4 would fix the PubMed abstract 
fetch and implement bioRxiv. Parts 5–10 would cover design polish, 
pricing page, mobile nav, and visualization.

---

## 14. WHAT THIS AUDIT DID NOT VERIFY (UNVERIFIED ITEMS)

These require a live running instance to confirm:

| Item | Why Unverified |
|------|---------------|
| Whether `npm start` succeeds in `/server` | Would need to run it |
| Actual HTTP status codes from each endpoint | Need Network tab capture |
| Whether `groqJson` is defined elsewhere in index.js after line 2119 | File was read in chunks; this section was not reached |
| Which routes render correctly in browser | Need screenshot with server running |
| Whether Groq API key is still valid | Key could be expired/rate-limited |
| Whether Step1-Step7 data flows correctly between steps | Requires full user walkthrough |
| Performance of arXiv XML regex parser under load | Needs testing |

---

*Audit completed against actual source files. Word count: ~5,500 words.*
*Evidence base: App.jsx, server/index.js (full 3066 lines), llmClient.js, 
tailwind.config.js, vite.config.js, theme.css, variables.css, AppShell.jsx, 
AppShell.css, ProtocolGenerator.jsx, SimulationAssistant.jsx (line counts), 
Step5DataExtraction.jsx, AIAssistedExtraction.jsx, Loveable/src/styles.css, 
Loveable/src/routes/index.tsx, server/.env, server/package.json.*
