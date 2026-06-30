# QUANTICLE COMPREHENSIVE REBUILD PLAN: PART 4
## Advanced Features — Evidence-Based, Corrected

**Evidence basis:** Full reads of `ProtocolGenerator.jsx` (165 lines), `DataHub.jsx` (145 lines), `AIAssistedScreening.jsx` (190 lines), `AIAssistedExtraction.jsx`, `Step5DataExtraction.jsx`, `Step6SynthesisReport.jsx` (exports audit), `server/index.js` (`/api/generate-protocol` and `/api/screen-with-ai` endpoints), `utils/toast.js`, `package.json`

---

## EXECUTIVE SUMMARY — CORRECTED STATE BEFORE PART 4

The original Part 4 plan contains multiple factual errors about what is and isn't implemented. Several "critical" items are wrong, several "missing" features already exist, and several proposed features are architecturally impossible in the current localStorage-only model.

| Original Claim | Actual State |
|---|---|
| "ProtocolGenerator doesn't call the server" | ❌ Wrong. It calls `/api/generate-protocol` at line 97. **The bug is a payload mismatch**, not a missing fetch. |
| "DataHub has no upload handler" | ❌ Wrong. `handleFileUpload` exists at line 10. **The bug is it only saves metadata**, not file content. |
| "ProtocolGenerator has dark-mode styles" | ❌ Wrong. Uses `bg-white`, `text-gray-900` — light theme Tailwind. Only `border-purple-500` is off-brand. |
| "Step6 needs toast notifications" | ❌ Wrong. Step6 already imports `{ toast } from 'sonner'` and calls `toast.success()`/`toast.error()` on every export. |
| "Add Sonner" (from Part 3) | ❌ Already installed: `"sonner": "^1.4.41"` in `package.json`. `utils/toast.js` wrapper also exists. |
| "Batch AI screening doesn't exist" | ✅ Correct — but the worse problem is that **per-study AI screening is fake**: `AIAssistedScreening.jsx` runs keyword heuristics, never calls the LLM. |
| "Step5 AI extraction not wired" | ❌ Wrong. `AIAssistedExtraction.jsx` calls `/api/extract-with-ai` at line 26. Extraction AI works. |
| "Collaboration, offline mode, Zotero, Slack, GDPR" | ❌ Not realistic for this architecture. All require a shared backend database. No user accounts exist. |

**New bugs found that were in no prior plan:**

1. **ProtocolGenerator payload mismatch:** Client sends `{protocolType, parameters, context}`. Server endpoint `/api/generate-protocol` destructures `{pico, reviewType, constraints, notes}` and immediately returns HTTP 400 if `pico` is missing — which it always is. Every protocol generation call fails silently with "Server error: 400."

2. **AIAssistedScreening is fake AI:** The component shows an "✨ AI Suggestion" button that calls `generateLocalSuggestion()` — a word-overlap heuristic that counts how many PICO terms appear in the title+abstract. It is not an LLM. The comment in the code says: *"For now, generate a local heuristic-based suggestion / In production, this would call an LLM endpoint."* Meanwhile, `/api/screen-with-ai` on the server accepts `{pico, records}` as a batch and calls the actual LLM — it's fully implemented and waiting to be used.

3. **DataHub persistence is zero:** `handleFileUpload` adds file objects to React state (`setRecords`). No `FileReader` is used, so file content is never read. No `localStorage.setItem` is called, so the list disappears on every page refresh. The "Files uploaded" counter resets to 0 on every load.

4. **Four legacy page files exist alongside the numbered Steps:** `ImportSearchResultsPage.jsx`, `ScreeningPage.jsx`, `SearchStrategyPage.jsx`, and `PICOQuestionBuilder.jsx` exist in the `guided-meta-analysis/` directory alongside Steps 1–7. None are in `App.jsx` routes. They appear to be superseded predecessors of Step3, Step4, Step2, and Step1 respectively. Their existence creates confusion for anyone reading the codebase.

5. **DataHub "Active projects" counter is hardcoded to 0:** The stat card at line 63 renders `<div>0</div>` unconditionally. After the Part 3 P1-A fix writes a project index to `localStorage.getItem('quanticle_projects')`, this counter should read from that index.

6. **ProtocolGenerator uses `alert()` for copy confirmation:** `handleCopyProtocol` calls `navigator.clipboard.writeText(...)` then `alert('Protocol copied to clipboard!')`. A native browser alert dialog is jarring and blocks the thread. Should be replaced with `toast.success('Copied to clipboard')` — sonner is already installed.

---

## PART 4 BACKLOG — CORRECTED & PRIORITIZED

### P0 — Broken Features (100% Failure Rate)

#### P0-A: Fix ProtocolGenerator payload mismatch

**File:** `client/my-react-app/src/pages/ProtocolGenerator.jsx` lines 97–115
**Server:** `server/index.js` lines 1649–1791

**Evidence of the mismatch:**

Client sends:
```js
body: JSON.stringify({
  protocolType,    // e.g. "pcr"
  parameters: dataToSend,  // { targetGene, templateDna, ... }
  context: currentProtocol.title,  // "PCR Amplification"
})
```

Server destructures:
```js
const { pico, reviewType, constraints, notes } = req.body;
if (!pico || !pico.population || !pico.outcome) {
  return res.status(400).json({ error: "INVALID_INPUT: incomplete PICO" });
}
```

The server was designed as a **systematic review protocol generator** (takes PICO → generates review protocol). The client is using it as a **lab protocol generator** (takes PCR parameters → generates lab procedure). These are completely different use cases using the same endpoint path.

**Root cause decision:** The server endpoint and the client component are solving different problems. This needs a design decision before any code is written:

**Option A — Fix the client to match the server:** ProtocolGenerator becomes a "systematic review protocol generator" that takes PICO input. The lab protocol (PCR, gel, transformation, etc.) use case is dropped. The client sends `{pico, reviewType, constraints, notes}`.

**Option B — Add a new server endpoint for lab protocols:** Keep the existing systematic review `/api/generate-protocol`, add `/api/generate-lab-protocol` that takes `{protocolType, parameters}` and generates step-by-step lab procedures. The client calls the new endpoint.

**Option B is recommended** because: (1) lab protocols are valuable and already well-structured in the UI with 8 protocol types and detailed parameter fields; (2) the systematic review protocol generator is also valuable; (3) merging them would confuse users. The new server endpoint is ~50 lines using `callLLM`.

**New endpoint spec:**
```js
app.post("/api/generate-lab-protocol", async (req, res) => {
  const { protocolType, parameters, context } = req.body;
  if (!protocolType || !parameters) return res.status(400).json({ error: "INVALID_INPUT" });
  const result = await callLLM({
    modelRole: 'small',
    systemPrompt: `You are a laboratory protocol expert. Generate a detailed, step-by-step lab protocol.
Return JSON: { "protocol": "full markdown text", "steps": [{"step": 1, "title": "...", "description": "...", "duration": "..."}], "safety": ["..."], "tips": ["..."] }`,
    messages: [{ role: 'user', content: `Protocol type: ${protocolType}\nContext: ${context}\nParameters: ${JSON.stringify(parameters, null, 2)}` }],
  });
  return res.json(result);
});
```

**Also fix:** Replace `alert('Protocol copied to clipboard!')` with `toast.success('Copied to clipboard')`.

**Time estimate:** 1 hour (30 min server endpoint + 30 min client URL update + alert fix).

**Success criteria:** Filling in the PCR form, clicking "Generate Protocol", and seeing a formatted protocol with numbered steps — not a "Server error: 400."

---

#### P0-B: Wire AIAssistedScreening to the real LLM endpoint

**File:** `client/my-react-app/src/pages/guided-meta-analysis/AIAssistedScreening.jsx` lines 46–62
**Server endpoint:** `server/index.js` lines 1240–1390 (`/api/screen-with-ai`)

**Evidence:** The current code:
```js
// For now, generate a local heuristic-based suggestion
// In production, this would call an LLM endpoint
const localSuggestion = generateLocalSuggestion(study, pico);
```

The local `generateLocalSuggestion` function (lines 68–101) counts how many PICO term words appear in the title+abstract, then applies a threshold (40% match → INCLUDE). This produces absurdly inaccurate results for short titles and gives identical confidence scores to very different studies.

The server's `/api/screen-with-ai` endpoint:
- Accepts `{ pico, records }` where `records` is an array of studies (up to 100 per batch)
- Builds a detailed per-study screening prompt using PICO criteria
- Returns per-record decisions with `decision`, `confidence`, `rationale`, `population_match`, `intervention_match`, `outcome_match`
- Is fully tested and has structured logging

**Fix:**

Replace `generateLocalSuggestion` with a real API call. The per-study "Get AI Suggestion" button in `AIAssistedScreening` sends a single study:

```js
const getAISuggestion = async () => {
  setLoading(true);
  setError(null);

  try {
    const response = await fetch('/api/screen-with-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pico, records: [study] }),
    });
    if (!response.ok) throw new Error(`Server error: ${response.status}`);
    const data = await response.json();
    const record = data.results?.[0];
    if (!record) throw new Error('No result returned');
    setSuggestion(record.decision);
    setConfidence(record.confidence);
    setReasoning(record.rationale);
    if (onSuggestion) onSuggestion(record);
  } catch (err) {
    setError(err.message);
  } finally {
    setLoading(false);
  }
};
```

**Time estimate:** 45 minutes.

**Success criteria:** Clicking "✨ AI Suggestion" on a study in Step4 shows an LLM-generated INCLUDE/EXCLUDE decision with a rationale that references specific PICO elements — not a generic keyword overlap score.

---

#### P0-C: Fix DataHub file persistence

**File:** `client/my-react-app/src/pages/DataHub.jsx`

**Evidence:** `handleFileUpload` adds file objects to React state but:
1. Never reads file content (no `FileReader`)
2. Never writes to `localStorage`
3. State resets to `[]` on every page load (line 4: `const [records, setRecords] = useState([])`)
4. "Files uploaded" counter shows the right number during a session but resets to 0 after refresh
5. "Research records" is hardcoded to 0 (line 61)
6. "Active projects" is hardcoded to 0 (line 66) — should read from the project index built in Part 3 P1-A

Also: DataHub uses raw Tailwind slate/white classes throughout (`text-slate-900`, `bg-white`, `border-slate-200`) — same pattern as MetaAnalysisFlowHome. After Part 2's theme migration, these classes won't respond to CSS variable changes.

**Fix — three parts:**

**Part A — Persist file records to localStorage:**
```js
const DATAHUB_KEY = 'quanticle_datahub_files';

// On load:
useEffect(() => {
  const saved = localStorage.getItem(DATAHUB_KEY);
  if (saved) setRecords(JSON.parse(saved));
}, []);

// On upload:
const handleFileUpload = (event) => {
  const files = Array.from(event.target.files || []);
  const newRecords = files.map((file, i) => ({
    id: `file_${Date.now()}_${i}`,
    fileName: file.name,
    fileType: file.type,
    size: (file.size / 1024).toFixed(2) + ' KB',
    uploadedAt: new Date().toISOString(),
    tags: [],
    project: 'Unassigned',
  }));
  const updated = [...newRecords, ...records];
  setRecords(updated);
  localStorage.setItem(DATAHUB_KEY, JSON.stringify(updated));
};
```

**Part B — Wire "Active projects" stat to the project index:**
```js
const [projectCount, setProjectCount] = useState(0);
useEffect(() => {
  const idx = JSON.parse(localStorage.getItem('quanticle_projects') || '[]');
  setProjectCount(idx.length);
}, []);
```

**Part C — Add delete functionality** (currently no way to remove an uploaded file):
Add a delete button per row that removes from both state and localStorage.

Note: Reading actual file content (CSV parsing, PDF text extraction) is a larger feature described in P2-A below. This P0-C only fixes the persistence gap.

**Time estimate:** 1 hour.

**Success criteria:** Uploading 3 files, refreshing the page, and seeing all 3 files still listed. "Active projects" counter shows the correct project count.

---

### P1 — Feature Gaps (Core Workflow Missing Pieces)

#### P1-A: Add batch AI screening to Step4

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step4Screening.jsx`
**Server:** `/api/screen-with-ai` accepts up to 100 records per batch

**Evidence:** Step4 allows per-study screening with keyboard shortcuts (Y/N/arrows) and per-study AI suggestions. There is no "Screen all pending studies with AI" action. For a typical systematic review with 200–500 studies at title/abstract screening, clicking through every study individually is impractical.

The server handles batching itself (up to 100 records per call), so the client needs to implement chunking for larger sets.

**Fix — add a "Screen All with AI" button:**
```js
const screenAllWithAI = async () => {
  const pending = studies.filter(s => s.status === 'pending');
  if (pending.length === 0) return toast.info('No pending studies to screen.');
  
  setBatchScreening(true);
  setBatchProgress({ done: 0, total: pending.length });

  const CHUNK_SIZE = 50; // conservative, well under the 100 limit
  const chunks = [];
  for (let i = 0; i < pending.length; i += CHUNK_SIZE) {
    chunks.push(pending.slice(i, i + CHUNK_SIZE));
  }

  const allResults = {};
  for (const chunk of chunks) {
    const response = await fetch('/api/screen-with-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pico, records: chunk }),
    });
    const data = await response.json();
    data.results?.forEach(r => { allResults[r.id] = r; });
    setBatchProgress(prev => ({ ...prev, done: prev.done + chunk.length }));
  }

  // Apply results but don't auto-confirm — let user review
  setStudies(prev => prev.map(s => allResults[s.id]
    ? { ...s, aiSuggestion: allResults[s.id].decision, aiConfidence: allResults[s.id].confidence, aiRationale: allResults[s.id].rationale }
    : s
  ));
  setBatchScreening(false);
  toast.success(`AI screened ${pending.length} studies. Review decisions before confirming.`);
};
```

**UX detail:** AI decisions should NOT auto-set `status` to included/excluded. They should populate an `aiSuggestion` field, show as a colored badge on each study card, and let the user confirm or override before the status changes. This prevents accidental bulk exclusions.

**Time estimate:** 2 hours.

**Success criteria:** Clicking "Screen All with AI" on 150 pending studies shows a progress bar counting up to 150 (in 3 batches of 50), then applies AI suggestion badges to all studies without changing their inclusion status until the user confirms.

---

#### P1-B: Add Step6 synthesis visualizations

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step6SynthesisReport.jsx`

**Evidence:** Step6 has excellent text exports (CSV, Excel, JSON, full report), but zero visual charts. The mention of "funnel plots" and "forest plots" in the step appears only as text recommendations ("Check for publication bias using funnel plots" at line 392), not as actual rendered charts. `recharts` is installed and used in SimulationAssistant — it can be used here too.

**What can be visualized without effect size data:**

The extraction data in Step5 already captures `study_design`, `sample_size`, `risk_of_bias`, `conflicts_of_interest`, and `outcome_measure`. From this, three immediately useful charts are buildable:

1. **Study design breakdown** — `BarChart` of `{RCT: 12, Cohort: 5, ...}` counts
2. **Risk of bias distribution** — `BarChart` of `{Low: 8, Moderate: 6, High: 3, Unclear: 1}`
3. **Sample size distribution** — `BarChart` with studies bucketed into ranges (0–50, 51–200, 200+)

**What requires effect size data (and is only shown if available):**

4. **Forest plot approximation** — If `effect_size` and `p_value` are populated across studies, render a horizontal `BarChart` (one row per study) showing effect direction. This is not a statistically rigorous meta-analytic forest plot (that requires confidence intervals and a pooled estimate), but it gives a visual overview of direction and magnitude.

**Fix:** After `Step6SynthesisReport` loads extraction data from localStorage, compute summary stats and render the three unconditional charts. Add a conditional forest plot section only when ≥3 studies have non-empty `effect_size` values.

**Time estimate:** 2.5 hours.

**Success criteria:** Step6 shows a study design bar chart, risk of bias bar chart, and sample size distribution chart above the existing text export section, using the recharts components already used in SimulationAssistant.

---

#### P1-C: Connect Step6 to `/api/describe-synthesis`

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step6SynthesisReport.jsx`

**Evidence:** `/api/describe-synthesis` is a fully implemented endpoint that takes `{pico, summary, extractionDataCount}` and returns a 2–3 sentence AI-written summary of patterns in the extracted data. Reading Step6's source, it computes summary statistics (study designs, outcomes, sample sizes) to display in the report, but does NOT call this endpoint. The AI-generated narrative is entirely absent from Step6.

**Fix:** After computing `summary` from extraction data, add one call:
```js
const aiResponse = await fetch('/api/describe-synthesis', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ pico, summary, extractionDataCount: screenedStudies.length }),
});
const { description } = await aiResponse.json();
setAiNarrative(description);
```
Render `aiNarrative` as a highlighted text block at the top of the synthesis section.

**Time estimate:** 45 minutes.

**Success criteria:** Opening Step6 after extracting data from 5+ studies shows a 2–3 sentence AI-written paragraph describing patterns — e.g., "The 7 included studies predominantly used RCT designs (5/7) with sample sizes ranging from 40 to 312 participants. Outcome measures varied, with glycemic control the most frequently reported endpoint."

---

### P2 — DataHub as a Real Data Workspace

#### P2-A: Implement CSV parsing and study import in DataHub

**File:** `client/my-react-app/src/pages/DataHub.jsx`

**Evidence:** DataHub's stated purpose — "Manage your research files, data, and project records in one organized workspace" — currently has no data pipeline. An uploaded CSV file is stored only as `{fileName, fileType, size, uploadedAt}`. A researcher who uploads a CSV of PubMed search results gets nothing back from DataHub — they'd need to go to Step3 (ImportResults) to actually parse the same file.

**The opportunity:** DataHub can become the central import hub that feeds Step3. Rather than each workflow step having its own file upload, users upload once to DataHub, and Steps 1–7 can pull from DataHub records.

**This is a multi-step feature:**

Step A (MVP) — Parse CSV content using `FileReader`:
```js
const handleFileUpload = async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  if (file.name.endsWith('.csv')) {
    const text = await file.text();
    const rows = parseCSV(text); // existing exportUtils or a new parser
    const record = {
      id: `file_${Date.now()}`,
      fileName: file.name,
      fileType: 'csv',
      rowCount: rows.length,
      columns: Object.keys(rows[0] || {}),
      preview: rows.slice(0, 5),  // first 5 rows for display
      uploadedAt: new Date().toISOString(),
    };
    // Save full data separately (could be large)
    localStorage.setItem(`datahub_file:${record.id}`, JSON.stringify(rows));
    // Save metadata to index
    const updated = [record, ...records];
    setRecords(updated);
    localStorage.setItem(DATAHUB_KEY, JSON.stringify(updated));
    toast.success(`Imported ${rows.length} rows from ${file.name}`);
  }
};
```

Step B — Add a data preview table that shows the first 10 rows and column names when a record is clicked.

Step C — Add "Import to Project" action: lets user pick an existing project and sends the parsed rows to that project's Step3 storage key.

**Time estimate:** Step A: 1.5 hours. Step B: 1 hour. Step C: 1 hour. Do them sequentially; each delivers value on its own.

**Success criteria for Step A:** Uploading a PubMed CSV export to DataHub shows the file with the correct row count and column list. Refreshing the page retains the record. Row count persists.

---

### P3 — Dead Code Cleanup

#### P3-A: Remove legacy page files

**Directory:** `client/my-react-app/src/pages/guided-meta-analysis/`

**Evidence:** Four files exist alongside the numbered Steps that are superseded predecessors:
- `ImportSearchResultsPage.jsx` — predecessor of `Step3ImportResults.jsx`
- `ScreeningPage.jsx` — predecessor of `Step4Screening.jsx`
- `SearchStrategyPage.jsx` — predecessor of `Step2SearchStrategy.jsx`
- `PICOQuestionBuilder.jsx` — predecessor of `Step1QuestionBuilder.jsx`

None are imported in `App.jsx`. They are dead code. Their existence means any developer searching the codebase for "how does search strategy work" finds two files and has to figure out which is canonical.

**Fix:** Verify none are imported anywhere with `grep -r "ImportSearchResultsPage\|ScreeningPage\|SearchStrategyPage\|PICOQuestionBuilder" src/`, then delete all four files and their associated CSS files if any.

**Time estimate:** 20 minutes.

**Success criteria:** `find src/ -name "*.jsx" | wc -l` decreases by 4. `grep -r "ScreeningPage" src/` returns nothing.

---

#### P3-B: Remove `generateLocalSuggestion` after P0-B

**File:** `AIAssistedScreening.jsx`

**Evidence:** After P0-B wires `AIAssistedScreening` to the real LLM endpoint, the `generateLocalSuggestion` function (lines 68–101) becomes dead code. It's 33 lines of word-overlap heuristics that should be deleted so it doesn't accidentally get re-used.

**Time estimate:** 10 minutes.

---

### P4 — Realistic Scope Exclusions

The following items from the original Part 4 plan are **not feasible** in the current architecture and should be deferred or reconsidered:

**P7-A: Collaboration features** — Requires a shared backend database (PostgreSQL, Firestore, etc.) and user authentication. The current stack has no user accounts. Every review lives in one browser's localStorage. Sharing a project requires exporting state and importing it in another browser. True collaboration requires a full backend rewrite — this is a product-level decision, not a sprint task.

**P7-C: Version control / snapshots** — localStorage has no versioning primitives. Storing project snapshots would require duplicating potentially large blobs under timestamped keys, with no diffing capability. The export-to-JSON feature in Step6 already provides manual snapshots. Automatic versioning requires a backend.

**P4-B: Offline mode** — The app already works offline for all data entry (localStorage is inherently offline). The only online-dependent features are LLM API calls. "Queueing LLM calls for later sync" would require a service worker and a backend queue. The real offline improvement is just ensuring all non-AI features work without a server — which they already do.

**P10-A: Zotero integration** — Requires Zotero API OAuth, a Zotero developer key, and either a backend callback URL or a browser extension. Not a sprint task.

**P10-B: Slack notifications** — Requires a Slack app, incoming webhooks, and a backend to send them (the frontend cannot call Slack directly due to CORS). Not a sprint task without a server-side job queue.

**P9-B: GDPR compliance** — No user accounts exist, no data is sent to any analytics service, all data is local. GDPR applies to personal data processors. localStorage data never leaves the user's browser. This is not a compliance requirement at this stage.

**P5-A: Anonymous usage analytics** — Before implementing analytics, decide what tool (Plausible, PostHog, or custom). Also: analytics require a backend receiver or a third-party service. Define the requirement before scoping the work.

**These are not being removed because they're bad ideas** — they're good ideas for a future version. They require architectural decisions (backend, auth, user accounts) that should happen as a separate initiative before any of these features are attempted.

---

## CORRECTED PRIORITY SEQUENCE

**Immediate (unblocks broken features):**
1. P0-A: Fix ProtocolGenerator payload — add `/api/generate-lab-protocol`, update client URL — 1 hour
2. P0-B: Wire AIAssistedScreening to real LLM — replace heuristic with fetch call — 45 min
3. P0-C: Fix DataHub persistence — localStorage reads/writes, project counter — 1 hour

**Short-term (completes the core workflow):**
4. P1-A: Batch AI screening in Step4 — chunked API calls, review-before-confirm UX — 2 hours
5. P1-B: Step6 visualizations — 3 charts from extraction data, conditional forest plot — 2.5 hours
6. P1-C: Connect Step6 to `/api/describe-synthesis` — AI narrative in synthesis section — 45 min

**Medium-term (DataHub as real workspace):**
7. P2-A Step A: CSV parsing in DataHub — FileReader + preview — 1.5 hours
8. P2-A Step B: Row preview table — click to expand — 1 hour
9. P2-A Step C: "Import to Project" — connect DataHub files to Step3 — 1 hour

**Cleanup (technical debt):**
10. P3-A: Delete 4 legacy page files — 20 min
11. P3-B: Delete `generateLocalSuggestion` — 10 min

**Corrected total estimate: ~12 hours** (original plan said 50 hours; most of that was for features that already exist, features that are architecturally impossible, or features that were overestimated).

---

## WHAT THE ORIGINAL PART 4 PLAN GOT WRONG

| Original Item | Problem |
|---|---|
| P0-A: "Wire ProtocolGenerator to server" | Already wired. Wrong payload sent. Fix is 1 hour, not described as the payload fix needed. |
| P0-B: "Complete DataHub import workflow" | Upload handler exists. Issue is persistence + content reading, not "no handler." |
| P0-C: "Fix ProtocolGenerator dark-mode styles" | Uses light Tailwind classes. Off-brand color is purple, not dark. |
| P2-A: "Batch AI screening — new feature" | Correct that it doesn't exist. But omits the bigger bug: single-study AI is fake keyword matching. |
| P3-A: "PDF/PRISMA reports, Word export, forest plot" | Overscoped and wrong. Step6 already has 4 export formats. The missing piece is charts within the app, not PDF generation. |
| P7-A/C, P10-A/B, P9-B | Architecturally impossible without a backend. Listed as sprint work. |
| Time estimates | `generate-protocol` ("1h" but missing the actual fix needed), DataHub ("2-3h"), analytics ("1.5h with local storage") — all based on wrong assumptions about current state. |

---

## FILE STATUS TABLE (PART 4 SCOPE)

| File | Status | Part 4 Action |
|---|---|---|
| `ProtocolGenerator.jsx` | ❌ Calls wrong endpoint with wrong payload | Fix payload + add new server endpoint (P0-A) |
| `AIAssistedScreening.jsx` | ❌ Fake AI (keyword heuristic) | Replace with real `/api/screen-with-ai` call (P0-B) |
| `DataHub.jsx` | ❌ No file persistence; counters hardcoded | Add localStorage, FileReader, project counter (P0-C, P2-A) |
| `Step4Screening.jsx` | ⚠️ No batch screening | Add "Screen All with AI" + chunked API calls (P1-A) |
| `Step6SynthesisReport.jsx` | ⚠️ No charts; no AI narrative | Add 3 extraction charts + describe-synthesis call (P1-B, P1-C) |
| `AIAssistedExtraction.jsx` | ✅ Calls real LLM endpoint | No change needed |
| `ImportSearchResultsPage.jsx` | ❌ Dead code | Delete (P3-A) |
| `ScreeningPage.jsx` | ❌ Dead code | Delete (P3-A) |
| `SearchStrategyPage.jsx` | ❌ Dead code | Delete (P3-A) |
| `PICOQuestionBuilder.jsx` | ❌ Dead code | Delete (P3-A) |
| `server/index.js` | ⚠️ Missing `/api/generate-lab-protocol` | Add new endpoint (P0-A) |
| `utils/toast.js` | ✅ Exists as sonner wrapper | No change; standardize import style |

---

*Last updated: 2026-06-15. All findings are grounded in direct source file reads.*
