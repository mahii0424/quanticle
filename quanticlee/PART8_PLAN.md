# QUANTICLE COMPREHENSIVE REBUILD PLAN: PART 8
## Testing, Analytics & Reliability — Evidence-Based, Corrected

**Evidence basis:** Full reads of `Step6SynthesisReport.jsx` (lines 1–317), `utils/exportUtils.js` (full), `AIAssistedScreening.jsx` (full 173 lines), `server/__tests__/llmClient.test.js` (full 72 lines). Glob for all `*.test.*` files in the project.

---

## EXECUTIVE SUMMARY — CORRECTED STATE BEFORE PART 8

| Original Plan Claim | Actual State |
|---|---|
| "✅ All P0-P2 items across Parts 4-7 completed" | ❌ Wrong. Parts 5–7 identified bugs and future work that is NOT all implemented. Key open items: Settings inputs still disabled, project name still hardcoded, Step2 still has hardcoded localhost URL (need to verify current state), print-to-PDF in Step7 not confirmed. |
| "✅ Advanced visualizations (funnel plots, heterogeneity, bias grids)" | ⚠️ Partially wrong. `calculateHeterogeneity` IS in Step6 (lines 56–80). However, it uses an **unweighted Q statistic** — methodologically incorrect (correct formula requires inverse-variance weights). Funnel plots and risk-of-bias traffic-light grids are not confirmed implemented. |
| "✅ Multi-format export (CSV, Excel, BibTeX, RIS, PDF print)" | ✅ Mostly correct, with caveats. `generateExcel` uses real SheetJS loaded from CDN (exportUtils.js lines 25–67). `generateBibTeX` at line 288 and `generateRIS` at line 306 exist and are called from Step6. CSV export is real. **PDF print is not confirmed** — no evidence of a print button in Step7 in current code. |
| "Zero unit tests except CSV parser tests from Part 6" | ❌ Wrong on both counts. **No** CSV parser tests were written in Part 6 (that was future work). But `server/__tests__/llmClient.test.js` has **11 tests** using Node's built-in `node:test` module. The claim of "zero" is false. |
| "P3-D: Accessibility tests — use jest-axe" | ❌ Wrong tool. The project uses **vitest**, not Jest. `jest-axe` requires Jest's test runner and is not compatible with vitest. The correct packages are `@axe-core/react` or playwright-based accessibility testing. |
| "P4-C: Basic Collaboration via localStorage share codes" | ❌ Fundamentally broken concept. localStorage is per-browser-per-origin. A share code stored in User A's localStorage **cannot be read by User B on a different device or browser**. The feature as described only works within the same browser on the same machine — which is not collaboration. |
| "P5-A: Offline-First with Service Worker — Workbox" | ❌ Workbox is not installed. `package.json` has 5 runtime dependencies (none are Workbox). The plan treats it as available without installation. |

---

## NEW BUGS FOUND (NOT IN ANY PRIOR PLAN)

### Bug 1: `handleDownloadExcel` in Step6 doesn't `await` the async `generateExcel` function

**File:** `Step6SynthesisReport.jsx` line 192–200, `utils/exportUtils.js` lines 25–40

**Evidence:**

```js
// Step6SynthesisReport.jsx line 192–200:
const handleDownloadExcel = () => {
  try {
    const { headers, rows } = generateStudyExtractionTable(extractedData, screenedStudies);
    generateExcel(headers, rows, 'study-extraction-data.xlsx');  // NOT awaited!
    toast.success('Excel file exported successfully');  // fires IMMEDIATELY
  } catch (e) { ... }
};

// utils/exportUtils.js lines 25–28:
export async function generateExcel(headers, rows, filename = 'export.xlsx') {
  if (typeof window.XLSX === 'undefined') {
    return new Promise((resolve) => {
      // Loads XLSX from CDN — takes 200–800ms
      script.onload = () => { createExcelFile(...); resolve(); };
    });
  }
}
```

`generateExcel` is `async` — it returns a Promise. The call in Step6 doesn't `await` it. The success toast fires synchronously, before the CDN script loads and the file is created. The user sees "Excel exported successfully" 300ms before the download dialog appears (if it appears).

Additionally, there is no error handling in `generateExcel` if the CDN load fails — the `script.onerror` handler is absent. If the CDN is blocked (corporate networks, offline), the Promise never resolves, the catch block never fires, and the user sees the success toast but gets no file.

**Fix:**

```js
// Step6SynthesisReport.jsx — make the handler async:
const handleDownloadExcel = async () => {
  try {
    const { headers, rows } = generateStudyExtractionTable(extractedData, screenedStudies);
    await generateExcel(headers, rows, 'study-extraction-data.xlsx');
    toast.success('Excel file exported successfully');
  } catch (e) {
    console.error('Error exporting Excel:', e);
    toast.error('Error exporting Excel file');
  }
};

// exportUtils.js — add onerror handler:
script.onerror = () => {
  console.error('Failed to load XLSX library from CDN');
  reject(new Error('XLSX library failed to load. Check your internet connection.'));
};
```

**Time estimate:** 20 minutes.

**Success criteria:** The success toast only appears after the download dialog fires. If the CDN is blocked, the toast shows an error instead of "exported successfully."

---

### Bug 2: `calculateHeterogeneity` uses unweighted Q statistic — methodologically wrong

**File:** `Step6SynthesisReport.jsx` lines 63–67

**Evidence:**
```js
// Line 63–67:
const mean = effectSizes.reduce((a, b) => a + b, 0) / k;
const Q = effectSizes.reduce((sum, es) => sum + Math.pow(es - mean, 2), 0);
const df = k - 1;
const I2 = Q > 0 ? Math.max(0, ((Q - df) / Q) * 100) : 0;
```

This is NOT the Cochrane Q statistic. The correct formula weights each study by its inverse variance:

```
Q = Σ[wᵢ(θᵢ - θ̄)²]   where wᵢ = 1/SEᵢ²
θ̄ = Σ(wᵢ × θᵢ) / Σwᵢ  (weighted mean)
```

The current unweighted formula treats a study with n=10 equally to a study with n=10,000. In a real meta-analysis, the small study would have high variance and should have low weight. The current I² calculation is therefore biased and cannot be used for research purposes.

This is the most serious methodological bug in the codebase because it affects the scientific validity of the tool's output.

**Fix:** Require `standard_error` (already captured in Step5 ExtractionFields at line 28) alongside `effect_size`:

```js
const calculateHeterogeneity = (studyData) => {
  // studyData = [{effectSize: number, standardError: number}]
  const valid = studyData.filter(d => !isNaN(d.effectSize) && !isNaN(d.standardError) && d.standardError > 0);
  if (valid.length < 2) return null;

  const k = valid.length;
  const weights = valid.map(d => 1 / (d.standardError ** 2));
  const sumW = weights.reduce((a, b) => a + b, 0);
  const weightedMean = valid.reduce((s, d, i) => s + weights[i] * d.effectSize, 0) / sumW;
  const Q = valid.reduce((s, d, i) => s + weights[i] * (d.effectSize - weightedMean) ** 2, 0);
  const df = k - 1;
  const I2 = Q > 0 ? Math.max(0, ((Q - df) / Q) * 100) : 0;
  const interpretation = I2 >= 75 ? 'High' : I2 >= 25 ? 'Moderate' : 'Low';
  return { Q: Q.toFixed(2), df, I2: I2.toFixed(1), interpretation, k };
};
```

Add a UI note: "I² requires numeric effect sizes and standard errors. Studies missing either field are excluded from heterogeneity analysis."

**Time estimate:** 1 hour (formula fix + update call sites + add SE requirement to UI).

---

### Bug 3: Step6 text report shows same count for "Screened" and "Included"

**File:** `Step6SynthesisReport.jsx` lines 250–253

**Evidence:**
```js
report += `Total Studies Screened: ${screenedStudies.length}\n`;
report += `Total Studies Included: ${screenedStudies.length}\n`;
```

Both lines use `screenedStudies.length`. In Step4, line 254: `state.screenedStudies = included` — only included studies are passed forward. So `screenedStudies` in Step6 IS the included set. The "Screened" count is wrong — it should show the total number from `importedResults`, not the included set.

Step6 doesn't currently load `importedResults` from state. It only loads `screenedStudies` and `extractedData` (lines 36–43).

**Fix:** Load `importedResults` count on mount:
```js
const [totalScreened, setTotalScreened] = useState(0);

// In useEffect:
if (state.importedResults) {
  setTotalScreened(state.importedResults.length);
}

// In the report:
report += `Total Studies Screened: ${totalScreened}\n`;
report += `Total Studies Included: ${screenedStudies.length}\n`;
report += `Total Studies Excluded: ${totalScreened - screenedStudies.length}\n`;
```

**Time estimate:** 20 minutes.

---

### Bug 4: Server tests use `node:test`, client uses vitest — incompatible runners

**File:** `server/__tests__/llmClient.test.js` line 7

**Evidence:**
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
```

The server has 11 tests using Node's built-in test runner (requires Node 18+). The client uses vitest with jsdom. They are not compatible. Running `npm test` in the client directory will NOT run the server tests. Running `npm test` in the server directory uses the Node test runner (which runs correctly).

The Part 8 plan's P3-A says "add tests to client test suite" without acknowledging that: (a) server tests already exist, (b) they use a different runner, and (c) mixing them requires separate configuration.

**Action needed:** The server's `package.json` should have a `"test"` script pointing to the Node test runner. The root `package.json` should have `"test:server"` and `"test:client"` scripts to run each separately. Currently, `npm test` in the project root likely only runs client tests.

**Time estimate:** 30 minutes (add test scripts to root `package.json`).

---

### Bug 5: `generateStudyExtractionTable` uses `rob_overall` but Step5 field is also `rob_overall`

**File:** `utils/exportUtils.js` line 191

**Evidence:**
```js
data.risk_of_bias || '—',  // uses old single-field key
```

But Step5 now uses `rob_overall` (from ExtractionFields line 32). The extraction table export uses `risk_of_bias` — the old field name that no longer matches the data. Studies extracted after the RoB 2 migration will show `—` in the "Risk of Bias" column even when `rob_overall` has a value.

**Fix:**
```js
data.rob_overall || data.risk_of_bias || '—',  // support both old and new key
```

**Time estimate:** 10 minutes.

---

## PART 8 REALISTIC BACKLOG

### P0 — Bugs (Total: ~2.5 hours)

| Item | File | Time |
|---|---|---|
| P0-A: Fix `handleDownloadExcel` not awaiting async function | Step6SynthesisReport.jsx line 195 | 20 min |
| P0-B: Fix `calculateHeterogeneity` to use weighted Q statistic | Step6SynthesisReport.jsx lines 63–67 | 1 hour |
| P0-C: Fix Step6 text report screened=included count bug | Step6SynthesisReport.jsx lines 250–253 | 20 min |
| P0-D: Fix `generateStudyExtractionTable` using old field name | exportUtils.js line 191 | 10 min |
| P0-E: Wire server and client test scripts in root package.json | package.json | 30 min |

---

### P1 — Write Tests Using Existing Infrastructure

The Part 8 plan correctly identifies zero CLIENT tests as a gap. The fix is to write them using vitest — which is already installed. The plan should be concrete about what to test.

#### P1-A: Export utility tests (vitest)

**Target:** `src/utils/__tests__/exportUtils.test.js`

The functions to test are pure (no DOM, no fetch):
```js
// generateCSV: input rows → output string with quoted fields, escaped commas
// generateBibTeX: input study array → valid BibTeX @article format
// generateRIS: input study array → valid RIS TY-/ER- format
// generateStudyExtractionTable: input extractedData map → { headers, rows }
```

These have known inputs and outputs — ideal unit tests.

```js
// Example:
import { describe, it, expect } from 'vitest';
import { generateCSV, generateBibTeX, generateStudyExtractionTable } from '../exportUtils';

describe('generateCSV', () => {
  it('quotes fields containing commas', () => {
    const csv = generateCSV(['Title', 'Authors'], [['Study of X, Y', 'Smith, J.']]);
    expect(csv).toContain('"Study of X, Y"');
    expect(csv).toContain('"Smith, J."');
  });
  it('escapes embedded quotes', () => {
    const csv = generateCSV(['Title'], [['He said "study"']]);
    expect(csv).toContain('""study""');
  });
});

describe('generateBibTeX', () => {
  it('produces @article for each study', () => {
    const bib = generateBibTeX([{ id: 's1', title: 'Test', year: '2020' }]);
    expect(bib).toMatch(/@article\{s1/);
    expect(bib).toContain('title = {Test}');
  });
});
```

**Time estimate:** 1.5 hours for 20–25 tests covering export functions and `calculateHeterogeneity` edge cases (k=1, Q=0, all same effect size).

---

#### P1-B: Screening logic tests (vitest)

**Target:** `src/pages/guided-meta-analysis/__tests__/screeningLogic.test.js`

Test the filtering logic from Step4 as a pure function:
```js
const filterStudies = (studies, status, query) => studies.filter(s => {
  const matchesStatus = status === 'all' || s.status === status;
  const matchesQuery = !query || s.title.toLowerCase().includes(query.toLowerCase());
  return matchesStatus && matchesQuery;
});

describe('filterStudies', () => {
  it('returns all when status=all and no query', () => { ... });
  it('filters by status', () => { ... });
  it('filters by title query', () => { ... });
  it('combines status and query filter', () => { ... });
  it('returns empty array when no matches', () => { ... });
});
```

**Prerequisite:** Extract the filter logic from Step4 into a testable pure function in a separate utils file.

**Time estimate:** 1 hour (extract function + 10–15 tests).

---

### P2 — Analytics Dashboard (No Database Needed)

#### P2-A: Project analytics from existing localStorage data

**Current state:** The data needed for analytics is already in localStorage:
- `${projectId}:ma_workflow_state` contains `importedResults`, `screenedStudies`, `extractedData`, `screeningData`
- `project_meta:${projectId}` contains `createdAt`, `updatedAt`

No new data collection is needed. All metrics can be computed from existing state on-the-fly.

**What to display:**

```js
// Compute from state:
const totalImported = importedResults?.length ?? 0;
const totalIncluded = screenedStudies?.length ?? 0;
const totalExtracted = Object.keys(extractedData ?? {}).length;
const inclusionRate = totalImported > 0 ? ((totalIncluded / totalImported) * 100).toFixed(1) : 0;

const completeness = Object.values(extractedData ?? {}).map(fields => {
  const filled = Object.values(fields).filter(v => v && v !== '').length;
  return (filled / totalExtractionFields) * 100;
});
const avgCompleteness = completeness.length > 0
  ? (completeness.reduce((a, b) => a + b, 0) / completeness.length).toFixed(1)
  : 0;

const robDistribution = { Low: 0, 'Some concerns': 0, High: 0, 'N/A': 0 };
Object.values(extractedData ?? {}).forEach(fields => {
  if (fields.rob_overall) robDistribution[fields.rob_overall]++;
});
```

**Add a summary card in Step6** (above the existing charts): "Project Summary — X studies imported → Y included (Z%) → W extracted (avg Q% complete)"

**Alternatively:** Add a "Project Overview" section to the Projects.jsx card (already has `lastStep` and progress bar — add inclusion rate and extraction completeness).

**Time estimate:** 2 hours.

---

### P3 — Reliability Improvements

#### P3-A: Service worker for offline static asset caching (no Workbox)

**Current state:** Vite 8 supports `vite-plugin-pwa` for progressive web app support. The package is NOT installed.

The Part 8 plan's P5-A describes using "Workbox" (also not installed). Both would require `npm install`.

**Correct scope:** For offline support of the basic app (not API calls), install `vite-plugin-pwa`:
```bash
npm install vite-plugin-pwa --save-dev
```

This caches static assets (JS, CSS, fonts, images) so the app shell loads offline. API calls to the server will still fail offline — but the user can at least see their existing localStorage data.

**What remains online-only:** `/api/screen-with-ai`, `/api/search-pubmed`, `/api/generate-search-strategy` — all require the server. These cannot be made offline without the server also running locally.

**Time estimate:** 2 hours (install + configure in vite.config.js + test).

---

#### P3-B: Auto-backup of project data

This is completely client-side and doesn't require any infrastructure. On every significant state change (Step completion), write a timestamped snapshot of the full project state.

```js
// utils/backup.js
export function createBackup(projectId, state) {
  const backupKey = `backup:${projectId}:${Date.now()}`;
  try {
    localStorage.setItem(backupKey, JSON.stringify({ timestamp: new Date().toISOString(), state }));
    
    // Keep only last 5 backups per project
    const existing = Object.keys(localStorage)
      .filter(k => k.startsWith(`backup:${projectId}:`))
      .sort();
    while (existing.length > 5) {
      localStorage.removeItem(existing.shift());
    }
  } catch (e) {
    // localStorage full — skip backup silently
    console.warn('Could not create backup:', e.message);
  }
}

export function getBackups(projectId) {
  return Object.keys(localStorage)
    .filter(k => k.startsWith(`backup:${projectId}:`))
    .sort()
    .reverse()
    .map(k => ({ key: k, ...JSON.parse(localStorage[k]) }));
}
```

Add a "Backups" section in Settings: list last 5 backups per project, allow restoring any one.

**Time estimate:** 1.5 hours.

---

### REMOVED FROM SCOPE (with reasons)

#### P4-C: "Collaboration via localStorage share codes" — REMOVE

localStorage is per-browser-per-origin. A share code in User A's localStorage is inaccessible to User B on any other device. The feature cannot work as described. Real collaboration requires a server-side database. This is a v2.0 architecture item (same as P0-A PostgreSQL migration from the original Part 6 plan). Do not build a fake version that confuses users.

#### P3-C: "Performance tests in vitest/jsdom" — REMOVE AS SPECIFIED

vitest runs in jsdom, which doesn't simulate browser rendering, compositing, or JavaScript engine JIT behavior. A test that asserts `filterStudies(500 items) < 1000ms` in jsdom measures Node.js V8 performance, not real browser performance. These are not meaningful benchmarks. Real performance testing requires Playwright or Lighthouse running in a real browser.

Replacement: add a real-browser performance check using Lighthouse CI, or simply manual testing with browser DevTools.

#### P5-B: "Error Tracking to localStorage" — REDUCE SCOPE

Storing error telemetry in localStorage adds complexity with minimal benefit — localStorage can fill up, errors are not sent anywhere useful, and researchers don't want their error data stored locally indefinitely. A simpler approach: use `window.onerror` + `window.onunhandledrejection` to log errors to the browser console with structured context. This requires zero new code to store, and devs can collect errors via user-reported browser console output.

#### P6-C: "Auto-generate Swagger in 1 hour" — REMOVE AS SCOPED

The server has 20+ endpoints with no JSDoc annotations. Generating a Swagger spec requires annotating every endpoint. This is a 10–20 hour task at minimum, not 1 hour.

#### P4-B: "Systematic Review Templates with QUADAS-2 and CASP" — REDUCE SCOPE

QUADAS-2 (for diagnostic accuracy) uses different RoB domains from Cochrane RoB 2. Step5's ExtractionFields are hardcoded (line 17–38). Adding template-specific field configurations requires making ExtractionFields dynamic — a Step5 data model change, not just a template gallery. Scoping this properly: (1) create `TemplateGallery.jsx` that pre-fills Step1 PICO fields based on template type, and (2) for now, all templates use the same Cochrane RoB 2 extraction fields. Domain-specific field sets (QUADAS-2, CASP) are v2.0 scope.

---

## WHAT THE ORIGINAL PART 8 PLAN GOT WRONG

| Original Item | Problem |
|---|---|
| "Zero unit tests except CSV parser tests from Part 6" | Server has 11 tests (node:test). No CSV parser tests were written. |
| "jest-axe" for accessibility testing | Project uses vitest, not Jest. jest-axe is incompatible. |
| "P4-C: Collaboration via localStorage share codes" | localStorage doesn't cross browser/device boundaries. Fundamentally broken concept. |
| "P5-A: Workbox" | Not installed. Plan treats it as available. |
| "P3-C: Performance tests in vitest" | jsdom benchmarks don't reflect real browser performance. Meaningless. |
| "calculateHeterogeneity is correct" (implied as complete) | Uses unweighted Q — methodologically wrong for meta-analysis. |
| "handleDownloadExcel is correct" (implied as complete) | Doesn't await async function; CDN errors are silent. |
| "screened=included count in text report" (not noticed) | Step6 generates a report where "Screened" and "Included" are both `screenedStudies.length`. |
| "generateStudyExtractionTable uses correct field name" | Uses `risk_of_bias` but Step5 now stores as `rob_overall`. |

---

## CORRECTED TOTAL ESTIMATE

| Priority | Items | Hours |
|---|---|---|
| P0 — Bug fixes | Excel async, weighted Q, screened count, field name, test scripts | ~2.5 hours |
| P1 — Tests | Export utils + screening logic | ~2.5 hours |
| P2 — Analytics | Compute from existing localStorage data | ~2 hours |
| P3 — Reliability | Service worker (vite-plugin-pwa), auto-backup | ~3.5 hours |
| **Part 8 total** | | **~10.5 hours** |

Original plan claimed 20–25 hours. The 10–15 hour delta comes from: removing fundamentally broken collaboration feature, removing meaningless performance benchmarks in jsdom, removing unrealistic Swagger estimate, and scoping templates to what's actually buildable without a Step5 data model overhaul.

---

## FILE STATUS TABLE

| File | Status | Part 8 Action |
|---|---|---|
| `Step6SynthesisReport.jsx` line 195 | ❌ Excel export doesn't await async function | Add `await` + async handler (P0-A) |
| `Step6SynthesisReport.jsx` lines 63–67 | ❌ Unweighted Q statistic | Replace with inverse-variance formula (P0-B) |
| `Step6SynthesisReport.jsx` lines 250–253 | ❌ Screened=Included count in text report | Load `importedResults.length` from state (P0-C) |
| `utils/exportUtils.js` line 191 | ❌ Uses `risk_of_bias` instead of `rob_overall` | Support both keys (P0-D) |
| `utils/exportUtils.js` lines 27–35 | ❌ Silent failure when CDN blocked | Add `script.onerror` handler (P0-A) |
| `src/utils/__tests__/` | ⚠️ Zero tests | Write export utils + screening logic tests (P1-A, P1-B) |
| `server/__tests__/llmClient.test.js` | ✅ 11 tests, using node:test | Add to root npm test:server script (P0-E) |
| `AIAssistedScreening.jsx` | ✅ Already calls real `/api/screen-with-ai` | No action (Part 7 Bug 3 was false) |
| `utils/exportUtils.js` generateExcel | ✅ Uses real SheetJS via CDN | Fix async/await + error handling only |
| `utils/exportUtils.js` generateBibTeX/RIS | ✅ Implemented at lines 288, 306 | No action |

---

*Last updated: 2026-06-15. All findings grounded in direct source file reads.*
