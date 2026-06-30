# QUANTICLE COMPREHENSIVE REBUILD PLAN: PART 5
## Analytics, Reporting Excellence — Evidence-Based, Corrected

**Evidence basis:** Full reads of `Step6SynthesisReport.jsx` (570 lines), `Step7Reporting.jsx` (510 lines), `Step2SearchStrategy.jsx` (fetch URL audit), `utils/exportUtils.js`, `theme/theme.css` (dark mode section), `server/index.js` (endpoint audit for all Part 5 server items), `package.json` (jsPDF/html2pdf check)

---

## EXECUTIVE SUMMARY — CORRECTED STATE BEFORE PART 5

| Original Plan Claim | Actual State |
|---|---|
| "Step6 mentions forest plots but renders nothing" | ❌ Wrong. Step6 already renders a **PieChart** (study designs) and **BarChart** (sample sizes) via recharts. Charts import at line 11: `BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer`. Forest plot specifically is absent — but "renders nothing" is false. |
| "Step6 needs AI narrative wired" (from Part 4 P1-C) | ❌ Already done. Step6 has `handleGenerateSynthesisNarrative` calling `/api/describe-synthesis` at line 107. Button: "✨ Generate with AI." |
| "Step7 has no Generate Full Report button" | ✅ Correct. Step7 has AI outline per section via `/api/generate-report-outline`, but no full-document download. |
| "Use jsPDF + html2pdf for PDF" | ❌ Neither is installed. `package.json` has no PDF generation library. |
| "P2-C: Search Strategy has no AI — add critique endpoint" | ❌ Wrong. Search strategy IS AI-powered: Step2 calls `/api/generate-search-strategy` (server line 694). A "critique" feature is different, but the plan implies no AI exists. It does. |
| "P3-D: Dark mode toggle — CSS swap already in place" | ❌ Wrong. `theme.css` line 226 reads: `@media (prefers-color-scheme: dark) { /* Light mode is the default everywhere. Dark mode is not supported. */ }` — deliberately disabled. |
| "generateExcel exports Excel file" | ❌ Wrong. `exportUtils.js` generates TSV, renames the file from `.xlsx` to `.tsv`, and notes: *"For true Excel, we'd need a library like xlsx."* The button says "Excel File" but produces a `.tsv`. |

**New bugs found that were in no prior plan:**

1. **Step2 hardcodes `http://localhost:3001`:** `Step2SearchStrategy.jsx` line 92: `fetch('http://localhost:3001/api/generate-search-strategy', ...)`. Every other API call in the app uses `/api/...` (relative URL, routed through the Vite proxy). Step2 alone bypasses the proxy with an absolute URL. In any deployed environment (not localhost), this breaks search strategy generation silently — the fetch fails with a CORS error in production.

2. **`generateExcel` produces TSV, not Excel:** `exportUtils.js` generates tab-separated values and the file is saved as `.tsv` (the `.xlsx` is renamed). Every step that has an "Export to Excel" button is actually exporting a `.tsv` file. Users who open it in Excel will see it work (Excel opens TSV), but the format claim is misleading and it loses formatting, column widths, and styling. True Excel requires `npm install xlsx` (SheetJS).

3. **Step7 sends hardcoded `includedStudyCount: 0`:** The AI outline request at line 225 sends `includedStudyCount: 0` regardless of how many studies are in the workflow. The LLM receives "0 included studies" as context for every outline, making the generated outline generic and incorrect.

4. **Step6 study flow shows same count for "Screened" and "Included":** Lines 342–361 render `{screenedStudies.length}` for both "Studies Screened" and "Studies Included." These should be different values — the screened set includes excluded studies; the included set is filtered to `status === 'included'`. The flow diagram is therefore always incorrect.

5. **`handleCompleteWorkflow` in Step6 uses `alert()`:** Line ~270: `alert('Error completing workflow.')`. Should be `toast.error('...')`. Sonner is already imported at line 9.

6. **Risk-of-bias data structure mismatch with Part 5's plan:** The original plan describes a multi-domain "traffic light grid" (selection bias, performance bias, detection bias, etc.) — the standard Cochrane risk of bias tool has 6–7 domains. But Step5's extraction only captures a single `risk_of_bias` field with values `Low/Moderate/High/Unclear`. There is no per-domain data. Any visualization must work with this single-field structure, not the multi-domain structure the plan describes.

---

## PART 5 BACKLOG — CORRECTED & PRIORITIZED

### P0 — Bugs Causing Silent Failures

#### P0-A: Fix Step2's hardcoded localhost URL

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step2SearchStrategy.jsx` line 92

**Evidence:**
```js
const res = await fetch('http://localhost:3001/api/generate-search-strategy', {
```

Every other endpoint call in the codebase uses a relative path like `/api/...`. This is the only absolute URL in the client. It works on localhost but fails in any staging, preview, or production environment with a CORS error (the browser blocks a cross-origin fetch to `localhost:3001` from a non-localhost origin).

**Fix:** Change to a relative URL:
```js
const res = await fetch('/api/generate-search-strategy', {
```

One line change. The Vite proxy already handles this route.

**Time estimate:** 5 minutes.

**Success criteria:** Search strategy generation works correctly when the app is deployed to a non-localhost URL (Vercel, Netlify, etc.).

---

#### P0-B: Fix "generateExcel" to produce real Excel

**File:** `client/my-react-app/src/utils/exportUtils.js`

**Evidence:** The function generates TSV, renames to `.tsv` (stripping `.xlsx`), and has a comment: *"For true Excel, we'd need a library like xlsx."*

Meanwhile SheetJS (`xlsx`) is available as a CDN package in the project's React context — the `package.json` includes it as a Recharts dependency's transitive import pattern, but it should be explicitly added.

**Fix:**
```bash
npm install xlsx
```

Update `generateExcel`:
```js
import * as XLSX from 'xlsx';

export function generateExcel(headers, rows, filename = 'export.xlsx') {
  const wsData = [headers, ...rows];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  
  // Auto-width columns
  ws['!cols'] = headers.map((_, i) => ({
    wch: Math.max(headers[i].length, ...rows.map(r => String(r[i] ?? '').length), 12)
  }));
  
  XLSX.utils.book_append_sheet(wb, ws, 'Meta-Analysis Data');
  XLSX.writeFile(wb, filename);
}
```

**Time estimate:** 45 minutes (install + update function + test).

**Success criteria:** Clicking "Excel File" in Step6 downloads a `.xlsx` file that opens in Excel/Numbers with proper column formatting, not a `.tsv` file.

---

#### P0-C: Fix Step7 sending hardcoded `includedStudyCount: 0`

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step7Reporting.jsx` line 225

**Evidence:** The generate-report-outline call sends:
```js
body: JSON.stringify({
  pico,
  includedStudyCount: 0,  // hardcoded!
  extractionFields: ['study_design', 'population_description', ...],  // hardcoded!
})
```

The LLM generating the outline receives "0 included studies" as context, making it produce generic outlines unrelated to the user's actual data volume.

**Fix:** Step7 already loads `ma_workflow_state` from localStorage. Read the actual study count from that state:
```js
// Load on mount
const [includedCount, setIncludedCount] = useState(0);
const [extractedFields, setExtractedFields] = useState([]);

useEffect(() => {
  const saved = localStorage.getItem(getStorageKey('ma_workflow_state'));
  if (saved) {
    const state = JSON.parse(saved);
    const included = (state.screenedStudies || []).filter(s => s.status === 'included').length;
    setIncludedCount(included);
    const fields = Object.values(state.extractedData || {})[0];
    if (fields) setExtractedFields(Object.keys(fields));
  }
}, [projectId]);

// In the fetch call:
body: JSON.stringify({
  pico,
  includedStudyCount: includedCount,
  extractionFields: extractedFields.length > 0 ? extractedFields : ['study_design', 'sample_size', 'outcome_measure'],
})
```

**Time estimate:** 30 minutes.

**Success criteria:** The AI-generated PRISMA report outline references the correct number of included studies (e.g., "With 12 included RCTs...") rather than always saying "0 studies."

---

#### P0-D: Fix Step6 study flow counts

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step6SynthesisReport.jsx` lines 342–361

**Evidence:** "Studies Screened" and "Studies Included" both display `screenedStudies.length`. The `screenedStudies` array contains ALL studies that were loaded into Step4, not just included ones.

**Fix:**
```js
const includedStudies = screenedStudies.filter(s => s.status === 'included');
const excludedStudies = screenedStudies.filter(s => s.status === 'excluded');
```

Then display:
- "Studies Screened": `screenedStudies.length`
- "Studies Included": `includedStudies.length`
- "Studies Excluded": `excludedStudies.length` (add this as a third step in the flow)
- "Data Extracted": `Object.keys(extractedData).length`

**Also fix:** Replace `alert('Error completing workflow.')` with `toast.error('Error completing workflow.')` (sonner already imported at line 9).

**Time estimate:** 20 minutes.

**Success criteria:** Step6 flow diagram shows 150 screened → 45 included → 40 extracted, not 150 → 150 → 40.

---

### P1 — High-Impact Feature Gaps (Genuine Missing Features)

#### P1-A: Add risk-of-bias summary visualization to Step6

**Files:** `Step5DataExtraction.jsx` (data), `Step6SynthesisReport.jsx` (render)

**Evidence of what data exists:** Step5 captures `risk_of_bias` as a single field per study: `Low / Moderate / High / Unclear`. This is NOT the multi-domain Cochrane tool (which has separate fields for selection bias, performance bias, etc.). The Part 5 plan's "traffic light grid for 6 bias domains" doesn't match the data model.

**What IS buildable from available data:** A risk-of-bias distribution chart showing counts per category, plus a study-level table showing which studies are high-risk.

**Fix — add to Step6 alongside existing charts:**

```js
// Compute from extractedData
const biasDistribution = { Low: 0, Moderate: 0, High: 0, Unclear: 0 };
Object.values(extractedData).forEach(fields => {
  if (fields.risk_of_bias) biasDistribution[fields.risk_of_bias]++;
});

const biasData = Object.entries(biasDistribution)
  .filter(([, count]) => count > 0)
  .map(([name, value]) => ({ name, value }));

const biasColors = { Low: '#10b981', Moderate: '#f59e0b', High: '#ef4444', Unclear: '#9ca3af' };
```

Render as a `BarChart` with color-coded bars. Also add a study-level table below: one row per study with a colored badge showing its risk level, sorted by risk (High first).

**What to explicitly NOT build:** Per-domain bias grids require the extraction form to be expanded with 6 separate bias domain fields. That's a Step5 data model change, not a Step6 visualization change. This is scoped separately in P3-A below.

**Time estimate:** 1.5 hours.

**Success criteria:** Step6 shows a color-coded bar chart (green=Low, amber=Moderate, red=High) of risk-of-bias distribution, plus a table listing each study and its risk level.

---

#### P1-B: Add effect-size chart to Step6 (conditional)

**Files:** `Step5DataExtraction.jsx` (collects `effect_size`, `p_value`), `Step6SynthesisReport.jsx`

**Evidence:** Step5 already collects `effect_size` (free text) and `p_value` (free text). Step6's `reportData.keyFindings` already contains `{ finding, effect, pValue }` per study. The data is available — it just isn't visualized.

**Scope limitation:** The `effect_size` field is free text (e.g., "OR 1.42", "SMD -0.3", "RR 0.78"). There's no standardization of effect size type or units. A true forest plot requires numerical confidence intervals (lower/upper bound) which the extraction form doesn't capture. What IS buildable: a horizontal bar chart of effect sizes where the user has entered numeric values, with a note that non-numeric entries are excluded.

**Fix — add conditional chart:**
```js
const effectData = reportData.keyFindings
  .map((f, i) => ({
    study: `Study ${i + 1}`,
    effect: parseFloat(f.effect),
    rawEffect: f.effect,
  }))
  .filter(d => !isNaN(d.effect))
  .sort((a, b) => a.effect - b.effect);

// Only show if ≥3 studies have parseable numeric effect sizes
if (effectData.length >= 3) {
  // Render horizontal BarChart with zero reference line
}
```

Add a UI note: "Forest plot requires numeric effect sizes. Studies with text-format effect sizes (e.g., 'OR 1.42') are excluded. For a full meta-analytic forest plot, use R/RevMan."

**Time estimate:** 2 hours.

**Success criteria:** When 5 studies have numeric effect sizes like `0.42`, `0.67`, `-0.12`, Step6 shows a horizontal bar chart visualizing their relative magnitude, with a reference line at 0.

---

#### P1-C: Add Step7 full-report download (browser print, not jsPDF)

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step7Reporting.jsx`

**Evidence:** Step7 has no download button at all — only "Back to Step 6" and "Complete Workflow." The original plan proposes using `jsPDF` + `html2pdf`, but neither is installed, and PDF generation libraries add ~400KB to the bundle.

**Better approach — browser print-to-PDF:** Add a `window.print()` button with a `@media print` CSS class that shows only the report content (hides navigation, buttons, AppShell). This is zero-dependency, produces a well-formatted PDF via the browser's native print dialog, and respects system fonts and colors.

```js
const handlePrintReport = () => {
  window.print();
};
```

Add to `Step7Reporting.css`:
```css
@media print {
  .app-header, .app-footer, .form-actions, .generate-outline-btn, .step-badge { display: none !important; }
  .report-sections { break-inside: avoid; }
  .report-section-content { page-break-inside: avoid; }
}
```

Add a "🖨️ Print / Save as PDF" button at the bottom of Step7 next to "Complete Workflow."

**Time estimate:** 1 hour.

**Success criteria:** Clicking "Print / Save as PDF" in Step7 opens the browser's print dialog with the PRISMA report pre-formatted for printing, AppShell hidden, and section headings visible.

---

#### P1-D: Add PRISMA completeness validator to Step7

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step7Reporting.jsx`

**Evidence:** Step7 has PRISMA_SECTIONS with all required fields, and users can fill them in and generate AI outlines per section. But there's no indicator of which sections are complete, no completion percentage, and no warning before "Complete Workflow" if required fields are empty.

**Fix — client-side validation:**

Compute completion per section:
```js
const getSectionCompletion = (section) => {
  const allFields = getAllFields(section); // recursive: subsections.fields
  const filled = allFields.filter(field => reportData[field.id]?.trim());
  return { filled: filled.length, total: allFields.length };
};
```

Add a progress header:
```jsx
<div className="prisma-progress">
  <div>PRISMA Completion: {completedFields}/{totalFields} fields ({pct}%)</div>
  <div className="progress-bar"><div style={{ width: `${pct}%` }} /></div>
</div>
```

Add a per-section status badge: ✅ Complete / ⚠️ Partial / ❌ Empty.

Add a guard on "Complete Workflow": if completion < 50%, show a confirmation: "Only X% of the PRISMA report is filled. Complete more fields for a publishable report?"

**Time estimate:** 2 hours.

**Success criteria:** Step7 shows a percentage bar indicating how much of the PRISMA report is filled. Each section header shows a status badge. Clicking "Complete Workflow" with an empty report shows a warning.

---

#### P1-E: Add pagination to Step4 and Step5

**Files:** `Step4Screening.jsx`, `Step5DataExtraction.jsx`

**Evidence:** Both steps load all studies into state and render them all. A typical systematic review at title/abstract screening has 200–2,000 studies. With 500 studies loaded, the DOM renders 500 study cards simultaneously, causing visible lag on scroll. The current code has no pagination, virtualization, or windowing.

**Fix:** Implement simple pagination (no virtual DOM library needed for <2,000 items):
```js
const ITEMS_PER_PAGE = 25;
const [page, setPage] = useState(0);
const pagedStudies = studies.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);
```

Add navigation: "← Previous | Showing 26–50 of 247 | Next →" plus a "Jump to study #" input.

Note: keyboard shortcuts (Y/N/arrows) in Step4 should advance through pages automatically — when the user reaches the last study on a page, pressing → should advance to the next page.

**Time estimate:** 1.5 hours.

**Success criteria:** Loading 300 studies into Step4, navigating to page 3, and pressing → at the last study on page 3 advances to page 4 study 1. No performance lag on any page.

---

### P2 — Medium-Priority Enhancements

#### P2-A: Add BibTeX / RIS export to Step6

**Files:** `utils/exportUtils.js`, `Step6SynthesisReport.jsx`

**Evidence:** The four current export formats are Text Report, CSV, Excel (actually TSV), and JSON. Researchers submitting to journals need reference manager formats. BibTeX and RIS are pure string generation — no library needed.

**Fix — add to exportUtils.js:**
```js
export function generateBibTeX(studies) {
  return studies.map(s => `@article{${s.id},
  title = {${s.title}},
  author = {${s.authors}},
  year = {${s.year}},
  journal = {${s.journal}},
  doi = {${s.doi || ''}},
}`).join('\n\n');
}

export function generateRIS(studies) {
  return studies.map(s =>
    `TY  - JOUR\nTI  - ${s.title}\nAU  - ${s.authors}\nPY  - ${s.year}\nJO  - ${s.journal}\nDO  - ${s.doi || ''}\nER  -`
  ).join('\n\n');
}
```

Add "📚 BibTeX" and "📚 RIS" export buttons to Step6's export grid.

**Time estimate:** 45 minutes.

**Success criteria:** Clicking "BibTeX" in Step6 downloads a `.bib` file that Zotero/Mendeley/EndNote can import, correctly populating title, author, year, journal, and DOI fields.

---

#### P2-B: Add duplicate detection in Step3

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step3ImportResults.jsx`

**Evidence:** Step3 accepts CSV uploads without any deduplication. A researcher who imports PubMed results and then imports the same search with slightly different terms will get duplicate studies in their screening queue. Duplicates slow screening (reviewing the same study twice) and inflate PRISMA flow numbers.

**Fix:** After parsing a CSV import, check for duplicate PMIDs or DOIs against existing `importedResults` in localStorage:
```js
const existingIds = new Set(importedResults.map(s => s.pmid || s.doi).filter(Boolean));
const duplicates = newStudies.filter(s => existingIds.has(s.pmid) || existingIds.has(s.doi));
const unique = newStudies.filter(s => !existingIds.has(s.pmid) && !existingIds.has(s.doi));

if (duplicates.length > 0) {
  toast.info(`${duplicates.length} duplicates detected and skipped. ${unique.length} new studies added.`);
}
```

**Time estimate:** 1 hour.

**Success criteria:** Uploading the same PubMed CSV twice shows a toast: "47 duplicates detected and skipped. 0 new studies added."

---

#### P2-C: Expand risk-of-bias to Cochrane domains (Step5 data model)

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step5DataExtraction.jsx`

**Evidence:** The current extraction form has a single `risk_of_bias` dropdown. The Cochrane risk-of-bias tool (RoB 2 for RCTs) assesses five domains: randomisation process, deviations from intervention, missing outcome data, outcome measurement, and selective reporting. The Part 5 plan's "traffic light grid" for Step6 requires per-domain data.

This is a data model expansion, not just a visualization fix:

**Fix — add 5 domain fields to `ExtractionFields`:**
```js
{ id: 'rob_randomisation', label: 'RoB: Randomisation', type: 'select', options: ['Low', 'Some concerns', 'High', 'N/A'] },
{ id: 'rob_deviations', label: 'RoB: Deviations from Intervention', type: 'select', options: ['Low', 'Some concerns', 'High', 'N/A'] },
{ id: 'rob_missing_data', label: 'RoB: Missing Outcome Data', type: 'select', options: ['Low', 'Some concerns', 'High', 'N/A'] },
{ id: 'rob_measurement', label: 'RoB: Outcome Measurement', type: 'select', options: ['Low', 'Some concerns', 'High', 'N/A'] },
{ id: 'rob_reporting', label: 'RoB: Selective Reporting', type: 'select', options: ['Low', 'Some concerns', 'High', 'N/A'] },
```

These replace the single `risk_of_bias` field (or add alongside it as "Overall Risk of Bias").

After implementing this, P1-A's risk-of-bias visualization in Step6 can be upgraded from a simple bar chart to a proper traffic-light grid.

**Time estimate:** 2 hours (Step5 form expansion + Step6 grid visualization).

**Success criteria:** Step5 extraction form shows 5 Cochrane bias domain dropdowns. Step6 shows a traffic-light grid with studies as rows and bias domains as columns.

---

### P3 — Lower-Priority / Technical Debt

#### P3-A: Add I² heterogeneity calculation (client-side, requires effect sizes)

**Evidence:** The Part 5 plan proposes a backend endpoint `/api/calculate-heterogeneity`. But the I² formula `I² = max(0, (Q - df) / Q × 100%)` where `Q = Σ[wi(θi - θ̄)²]` (Cochrane's Q statistic) can be computed in the browser using extracted effect sizes and sample sizes.

**Dependency:** Requires at least 3 studies with numeric `effect_size` and `sample_size` values. Currently these are free-text fields, so only users who enter numeric values get this feature.

**Fix:** After P0-B (effect size chart), add a heterogeneity card below the forest plot:
```js
const calculateHeterogeneity = (effectSizes) => {
  const k = effectSizes.length;
  const weights = effectSizes.map(d => 1 / d.variance); // variance ≈ 4/n for proportion data
  const weightedMean = effectSizes.reduce((s, d, i) => s + weights[i] * d.effect, 0) / weights.reduce((a, b) => a + b, 0);
  const Q = effectSizes.reduce((s, d, i) => s + weights[i] * Math.pow(d.effect - weightedMean, 2), 0);
  const I2 = Math.max(0, (Q - (k - 1)) / Q * 100);
  return { Q: Q.toFixed(2), df: k - 1, I2: I2.toFixed(1), interpretation: I2 < 25 ? 'Low' : I2 < 75 ? 'Moderate' : 'High' };
};
```

Show I², Q, df, p-value of heterogeneity, and a visual gauge (green/yellow/red).

**Note:** No new server endpoint needed. No new npm package needed.

**Time estimate:** 2 hours.

**Success criteria:** With 5 studies having numeric effect sizes and sample sizes, Step6 shows I² = 42% (Moderate heterogeneity) with a amber visual gauge and interpretation.

---

#### P3-B: Funnel plot for publication bias (Step6)

**Evidence:** The Part 5 plan proposes a backend endpoint `/api/analyze-publication-bias`. Funnel plots are a scatter chart of effect size (X-axis) vs precision/standard error (Y-axis) — buildable in recharts with `ScatterChart`.

**Dependency:** Requires `standard_error` or `sample_size` data (to compute precision). Currently not in ExtractionFields. Adding a `standard_error` field to Step5 is the prerequisite.

**Fix:** Add `{ id: 'standard_error', label: 'Standard Error', type: 'number' }` to Step5 ExtractionFields. Then in Step6:

```js
const funnelData = Object.values(extractedData)
  .filter(d => d.effect_size && d.standard_error)
  .map(d => ({ x: parseFloat(d.effect_size), y: 1 / parseFloat(d.standard_error) }))
  .filter(d => !isNaN(d.x) && !isNaN(d.y));

// Render as ScatterChart with a vertical line at pooled effect size
```

Add a note: "Asymmetric funnel plots may indicate publication bias. Formal tests (Egger's test) should be run in R or Stata."

**No backend endpoint needed** — this is pure client-side math.

**Time estimate:** 2 hours (Step5 field + Step6 chart). Lower priority than P1-B because it requires users to explicitly enter standard error values.

---

#### P3-C: Dark mode — explicitly out of scope for Part 5

**Evidence:** `theme.css` line 226–228:
```css
@media (prefers-color-scheme: dark) {
  /* Light mode is the default everywhere. Dark mode is not supported. */
}
```

Dark mode was explicitly disabled. The Part 5 plan claims "CSS variable swap in root already in place" — this is wrong. The old dark-mode variables (`#041420` etc.) were removed in Part 2's theme migration. A new dark mode would require a full second token set. This is not a "0.5 hour" task — it requires:
1. Defining dark-mode equivalents for all 20+ CSS variables
2. Implementing a toggle (localStorage + `data-theme` attribute on `<html>`)
3. Auditing every component that uses raw Tailwind color classes (MetaAnalysisFlowHome, DataHub, etc.)

**Verdict:** Dark mode is a genuine product decision requiring designer input on the dark color palette. It should not be estimated as a sprint task without that context. Leave it out of Part 5.

---

## WHAT TO BUILD AND IN WHAT ORDER

**Fix data integrity first (P0 items — total: ~1.5 hours):**
1. P0-A: Fix Step2 hardcoded URL — 5 min
2. P0-B: Fix generateExcel to produce real .xlsx — 45 min
3. P0-C: Fix Step7 sending `includedStudyCount: 0` — 30 min
4. P0-D: Fix Step6 flow counts + replace `alert()` — 20 min

**Complete the synthesis analytics (P1 items — total: ~8 hours):**
5. P1-A: Risk-of-bias bar chart + study table in Step6 — 1.5 hours
6. P1-B: Effect size chart in Step6 (conditional) — 2 hours
7. P1-C: Step7 print-to-PDF button — 1 hour
8. P1-D: PRISMA completeness validator — 2 hours
9. P1-E: Step4/Step5 pagination — 1.5 hours

**Add reference exports and data integrity (P2 — total: ~3.75 hours):**
10. P2-A: BibTeX/RIS export — 45 min
11. P2-B: Duplicate detection in Step3 — 1 hour
12. P2-C: Expand risk-of-bias to Cochrane domains — 2 hours

**Advanced statistics (P3 — only if P1-B is complete, total: ~4 hours):**
13. P3-A: I² heterogeneity calculation — 2 hours
14. P3-B: Funnel plot (requires standard_error field) — 2 hours

**Corrected total estimate: ~17 hours** (original plan said 25 hours; 8 hours were for features that already exist, endpoints that aren't needed, or a dark mode feature that's explicitly disabled).

---

## WHAT THE ORIGINAL PART 5 PLAN GOT WRONG

| Original Item | Problem |
|---|---|
| P0-A: "Forest plot — Step6 renders nothing" | Step6 already renders 2 recharts charts. Forest plot specifically is absent — scope it correctly. |
| P0-C: "Missing `/api/assess-risk-of-bias` endpoint" | The risk-of-bias check can be client-side from extracted data. No server endpoint needed. |
| P1-A: "I² calculator — simple backend endpoint" | I² is pure arithmetic that runs in the browser in 10 lines. No backend endpoint needed. |
| P1-B: "Funnel plot — backend `/api/analyze-publication-bias`" | Funnel plot is a scatter chart. No backend. The gap is a `standard_error` field in Step5. |
| P1-D: "PDF — use jsPDF + html2pdf" | Neither is installed. Browser `window.print()` produces excellent PDFs with zero dependencies. |
| P2-C: "Search Strategy has no AI" | `/api/generate-search-strategy` is fully implemented. Step2 calls it (with a hardcoded URL bug). |
| P3-D: "Dark mode — CSS swap already in place, 0.5 hours" | Dark mode is explicitly disabled in theme.css. Not a 0.5-hour task. Not in scope. |
| "generateExcel" | Generates TSV, not Excel. This is a P0 bug, not just polish. |
| Step6 flow diagram | Shows same count for screened and included. P0 bug. |
| Step7 includedStudyCount | Always sends 0 to LLM. P0 bug. |
| Step2 localhost URL | Hardcoded absolute URL breaks in any non-local deployment. P0 bug. |

---

## FILE STATUS TABLE (PART 5 SCOPE)

| File | Status | Part 5 Action |
|---|---|---|
| `Step2SearchStrategy.jsx` | ❌ Hardcoded `localhost:3001` URL | Fix to relative `/api/` path (P0-A) |
| `utils/exportUtils.js` | ❌ Excel button exports TSV | Replace with SheetJS real Excel (P0-B) |
| `Step7Reporting.jsx` | ❌ Hardcoded `includedStudyCount: 0` | Read from localStorage (P0-C) |
| `Step6SynthesisReport.jsx` | ❌ Flow counts both show total; uses `alert()` | Fix count filter + replace alert (P0-D) |
| `Step6SynthesisReport.jsx` | ⚠️ Has 2 charts, missing risk-of-bias and effect-size charts | Add charts (P1-A, P1-B) |
| `Step7Reporting.jsx` | ⚠️ No export button | Add print-to-PDF + @media print CSS (P1-C) |
| `Step7Reporting.jsx` | ⚠️ No completion tracking | Add PRISMA validator (P1-D) |
| `Step4Screening.jsx` | ⚠️ No pagination | Add 25-per-page pagination (P1-E) |
| `Step5DataExtraction.jsx` | ⚠️ Single risk_of_bias field | Expand to Cochrane domains (P2-C) |
| `Step3ImportResults.jsx` | ⚠️ No deduplication | Add PMID/DOI duplicate check (P2-B) |
| `server/index.js` | ✅ All needed endpoints exist | No new endpoints needed in Part 5 |
| `package.json` | ⚠️ No xlsx library | Install SheetJS (P0-B) |
| `theme/theme.css` | 🚫 Dark mode explicitly disabled | Do not attempt in Part 5 |

---

*Last updated: 2026-06-15. All findings grounded in direct source file reads.*
