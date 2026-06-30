# QUANTICLE COMPREHENSIVE REBUILD PLAN: PART 7
## Completing Remaining Gaps — Evidence-Based, Corrected

**Evidence basis:** Full reads of `Step4Screening.jsx` (549 lines), `Step4Screening.css` (393 lines), `AppShell.jsx` (115 lines), `AppShell.css` (205 lines), `Step5DataExtraction.jsx` (lines 1–100), `Step3ImportResults.jsx` (full)

---

## EXECUTIVE SUMMARY — CORRECTED STATE BEFORE PART 7

| Original Plan Claim | Actual State |
|---|---|
| "✅ Cochrane RoB 2 assessment integration" | ✅ Correct. Step5 lines 31–37 already have all 5 Cochrane RoB 2 domains (randomisation, deviations, missing data, outcome measurement, selective reporting) plus overall rating. |
| "✅ Advanced visualizations (funnel plots, heterogeneity gauges, risk-of-bias grids)" | ❌ Wrong. All three were Part 5 P1-A, P1-B, P3-A, P3-B — future work. Not implemented. |
| "✅ Multi-format export (BibTeX, RIS, Excel, PDF)" | ❌ Wrong. BibTeX/RIS (Part 5 P2-A), real Excel (Part 5 P0-B), and print-to-PDF (Part 5 P1-C) are all unimplemented. Current code still exports TSV with `.xlsx` extension. |
| "✅ PubMed search + Crossref enrichment" | ❌ Wrong. Server endpoints are real, but the client UI (Part 6 P1-A, P1-B) was future work. No client UI for either exists yet. |
| "✅ Unit test foundation (18 tests for CSV parser)" | ❌ Fabricated. Zero tests written. Part 6 P2-C was to write first tests — future work. |
| "P4-A: Mobile Responsive — current UI breaks on screens <1200px" | ❌ Wrong. `AppShell.css` lines 120–205: full `@media (max-width: 768px)` breakpoints, nav hidden, mobile menu shown. `Step4Screening.css` lines 359–393: both tablet AND mobile breakpoints already present. Navigation and Step4 layout ARE responsive. |
| "P4-B: No keyboard navigation, no ARIA labels" | ❌ Wrong. Step4 has FULL keyboard shortcuts: Y=include, N=exclude, ArrowRight=next, ArrowLeft=previous, Shift+?=help. `KeyboardShortcutsHelp` component imported at line 11. `aria-label="Toggle menu"` on AppShell mobile button. |
| "P4-C: Batch Operations — current UI requires clicking each study individually" | ❌ Wrong. `handleBatchScreenAll` (Step4 lines 182–241) calls `/api/screen-with-ai` in chunks of 100. "🤖 Screen All Pending with AI" button renders at line 325 when pending studies exist. Batch AI screening IS implemented. |
| "P4-D: No advanced search/filtering" | ❌ Partially wrong. Step4 already has a status filter dropdown (all/included/excluded/pending) at lines 451–460. Pagination (25 per page, ← → navigation) is already implemented at lines 444, 490–524. What's genuinely missing is text search by title/author. |
| "No progress recovery for network failures" | ❌ Partially wrong. Step4 saves on every individual screening decision (lines 162–180). Step5 saves on every field change (lines 91–97). Auto-save IS implemented. |

---

## NEW BUGS FOUND (NOT IN ANY PRIOR PLAN)

### Bug 1: Step4Screening.css has dark-theme remnants — invisible elements on light background

**File:** `Step4Screening.css` — multiple locations

**Evidence:**

```css
/* Line 213–222: */
.notes-input {
  background-color: var(--color-navy);  /* dark color in light theme */
  border: 2px solid rgba(255, 255, 255, 0.1);  /* near-invisible on light bg */
}

/* Line 89–93: */
.progress-bar-container {
  background-color: rgba(255, 255, 255, 0.05);  /* invisible on #fcfcfb */
}

/* Line 163–169: */
.study-abstract h4 {
  border-bottom: 2px solid rgba(255, 255, 255, 0.08);  /* invisible on light bg */
}

/* Line 274: */
.study-list {
  background-color: rgba(0, 0, 0, 0.2);  /* visible dark container, design system inconsistent */
}

/* Lines 284–286: */
.study-item {
  background-color: rgba(255, 255, 255, 0.04);  /* 4% white on white = invisible */
  border: 1px solid rgba(255, 255, 255, 0.08);  /* invisible border */
}
```

These are dark-theme colors carried over from the original design. In the current light theme (`--background: #fcfcfb`):
- The notes textarea renders with a dark navy background — dark text on dark background
- Progress bar track is invisible (white-on-white)
- Study abstract section divider is invisible
- Study list items have no visible background or border

**Fix:** Replace all dark-specific rgba values with CSS variable equivalents:
```css
.notes-input {
  background-color: var(--background);
  border: 1px solid var(--border);
}
.progress-bar-container {
  background-color: var(--border);  /* visible track */
}
.study-abstract h4 {
  border-bottom: 1px solid var(--border);
}
.study-list {
  background-color: var(--surface-elevated, #f5f5f3);
}
.study-item {
  background-color: var(--background);
  border: 1px solid var(--border);
}
```

**Time estimate:** 45 minutes.

**Success criteria:** The Step4 notes textarea is visible with a white background and border. Progress bar shows a visible track. Study list items have clear borders.

---

### Bug 2: `toast.loading()` in batch screening never dismissed — spinner persists forever

**File:** `Step4Screening.jsx` line 195

**Evidence:**
```js
// Line 195:
toast.loading(`Screening ${pending.length} studies with AI...`);

// Line 236 (success path):
toast.success(`Batch screening complete! ${...} included.`);  // NEW toast, original loading stays

// Line 239 (error path):
toast.error('Batch screening failed. Please try again.');  // NEW toast, original loading stays
```

Sonner's `toast.loading()` creates a persistent toast with a spinner that stays until explicitly dismissed. The current code creates a success or error toast as a second separate toast, leaving the spinner running forever. After batch screening, the user sees both a success banner AND a never-dismissing loading spinner.

**Fix:** Use Sonner's toast ID pattern:
```js
const toastId = toast.loading(`Screening ${pending.length} studies with AI...`);

// Success:
toast.success(`Batch screening complete! ${included} included.`, { id: toastId });

// Error:
toast.error('Batch screening failed. Please try again.', { id: toastId });
```

**Time estimate:** 10 minutes.

---

### Bug 3: `AIAssistedScreening` uses keyword heuristic, batch screening uses real LLM — inconsistent

**File:** `AIAssistedScreening.jsx` (confirmed in Part 4 audit), `Step4Screening.jsx` line 182

**Evidence:** When a user clicks "🤖 Get AI Suggestion" on an individual study in Step4, `AIAssistedScreening` runs `generateLocalSuggestion()` — a keyword overlap heuristic that compares study tokens against PICO terms. It does not call the server.

When a user clicks "🤖 Screen All Pending with AI," `handleBatchScreenAll` calls `/api/screen-with-ai` — the real LLM endpoint that returns `{ decision: 'INCLUDE' | 'EXCLUDE', rationale, confidence }`.

The two AI buttons in the same step give qualitatively different results. A study might get "Include (65% confidence, heuristic)" individually but "Exclude (AI: no matching population)" in batch — or vice versa. Users have no indication these use different logic.

**Fix:** Replace `generateLocalSuggestion()` in `AIAssistedScreening.jsx` with a real call to `/api/screen-with-ai` for a single study:
```js
const getSuggestion = async () => {
  setLoading(true);
  const res = await fetch('/api/screen-with-ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pico, records: [study] }),
  });
  const data = await res.json();
  const result = data.results?.[0];
  setSuggestion({
    decision: result.decision,
    rationale: result.rationale,
    confidence: result.confidence,
  });
  setLoading(false);
};
```

**Time estimate:** 1 hour.

**Success criteria:** Clicking "Get AI Suggestion" for a single study calls the real LLM (same as batch) and returns a consistent decision with rationale. The keyword heuristic is removed.

---

### Bug 4: Study sidebar truncates all titles regardless of length

**File:** `Step4Screening.jsx` line 485

**Evidence:**
```js
<div className="study-item-title">{study.title.substring(0, 50)}...</div>
```

Every title in the sidebar ends with `...` even if the title is 12 characters long. A study titled "Aspirin trial" renders as "Aspirin trial..."

**Fix:**
```js
<div className="study-item-title">
  {study.title.length > 50 ? study.title.substring(0, 50) + '…' : study.title}
</div>
```

**Time estimate:** 5 minutes.

---

## PART 7 REALISTIC BACKLOG

### P0 — Bug Fixes (Total: ~2 hours)

| Item | File | Time |
|---|---|---|
| P0-A: Fix Step4 dark-theme CSS remnants | Step4Screening.css | 45 min |
| P0-B: Fix `toast.loading()` never dismissed | Step4Screening.jsx line 195 | 10 min |
| P0-C: Fix individual AI suggestion using keyword heuristic | AIAssistedScreening.jsx | 1 hour |
| P0-D: Fix sidebar unconditional `...` truncation | Step4Screening.jsx line 485 | 5 min |

---

### P1 — Complete Unfinished Work from Parts 5 and 6

The Part 7 plan proposes new features, but Parts 5 and 6 have substantial planned work that was NOT completed. These should be completed before adding more scope.

#### P1-A: Implement real Excel export (from Part 5 P0-B)

Install SheetJS and replace the TSV generator in `utils/exportUtils.js`. All "Excel File" export buttons currently produce `.tsv` files. See Part 5 P0-B for the implementation.

**Time estimate:** 45 minutes.

---

#### P1-B: Fix Step2 hardcoded localhost URL (from Part 5 P0-A)

`Step2SearchStrategy.jsx` line 92 calls `fetch('http://localhost:3001/api/generate-search-strategy', ...)`. One-line change to `/api/generate-search-strategy`. See Part 5 P0-A.

**Time estimate:** 5 minutes.

---

#### P1-C: Add BibTeX and RIS export (from Part 5 P2-A)

Add `generateBibTeX` and `generateRIS` functions to `utils/exportUtils.js`. Add export buttons to Step6. See Part 5 P2-A.

**Time estimate:** 45 minutes.

---

#### P1-D: Add print-to-PDF in Step7 (from Part 5 P1-C)

Add `window.print()` button + `@media print` CSS to Step7. No library install needed. See Part 5 P1-C.

**Time estimate:** 1 hour.

---

#### P1-E: Wire risk-of-bias visualization to Step6 (from Part 5 P1-A)

Step5 already captures 5 Cochrane RoB 2 domains. Step6 has recharts. Add a color-coded bar chart of domain-level bias distribution using the existing data. See Part 5 P1-A.

**Time estimate:** 1.5 hours.

---

#### P1-F: Fix Settings page disabled inputs (from Part 6 P0-F)

Settings.jsx has all inputs permanently `disabled`. Wire to `useState` + localStorage. See Part 6 P0-F.

**Time estimate:** 1.5 hours.

---

#### P1-G: Fix project name "Review {date}" hardcoding (from Part 6 P0-D)

MetaAnalysisFlowHome.jsx names every project `"Review ${new Date().toLocaleDateString()}"`. Add a name input before creating the project. See Part 6 P0-D.

**Time estimate:** 1 hour.

---

#### P1-H: Add PubMed search UI in Step3 (from Part 6 P1-A)

Server endpoint `/api/search-pubmed` is fully implemented. Add a "Search PubMed" tab in Step3 that calls it and adds results to the import list. See Part 6 P1-A.

**Time estimate:** 3 hours.

---

#### P1-I: Fix Step7 `includedStudyCount: 0` hardcode (from Part 5 P0-C)

Step7 sends `includedStudyCount: 0` to the LLM for every outline. Read actual count from localStorage. See Part 5 P0-C.

**Time estimate:** 30 minutes.

---

### P2 — Genuine New Features

These are features not in any prior plan that are actually missing.

#### P2-A: Add title/author text search in Step4

**Current state:** Step4 has status filter (all/included/excluded/pending, at line 451) and pagination (25 per page, at line 444). There is NO text search — a user with 500 studies can't search for "Smith 2020" to jump to a specific study.

**Fix:** Add a search input above the filter dropdown:
```jsx
const [searchQuery, setSearchQuery] = useState('');

const filteredStudies = studies.filter(s => {
  const matchesStatus = filterStatus === 'all' || s.status === filterStatus;
  const q = searchQuery.toLowerCase();
  const matchesSearch = !q || 
    s.title.toLowerCase().includes(q) ||
    (s.authors && s.authors.toLowerCase().includes(q)) ||
    (s.year && s.year.toString().includes(q));
  return matchesStatus && matchesSearch;
});
```

In the sidebar header:
```jsx
<input
  type="search"
  value={searchQuery}
  onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(0); }}
  placeholder="Search title, author, year..."
  style={{ width: '100%', padding: '6px', border: '1px solid var(--border)', borderRadius: '4px', marginBottom: '8px' }}
/>
```

Reset to page 0 on any search change to avoid showing an empty page.

**Time estimate:** 45 minutes.

**Success criteria:** Typing "Smith" in the search box shows only studies with "Smith" in the title or authors. Clearing the search restores all studies. Search works in combination with the status filter.

---

#### P2-B: Add manual multi-select bulk actions in Step4

**Current state:** Batch AI screening exists (click one button → all pending studies processed). But there's no way for a user to manually select a specific subset of studies and bulk-mark them. For example: select 15 studies from a specific lab and mark them all excluded.

**Fix:** Add checkboxes to sidebar study items and a bulk action toolbar:
```jsx
const [selectedIds, setSelectedIds] = useState(new Set());

// In sidebar item:
<input
  type="checkbox"
  checked={selectedIds.has(study.id)}
  onChange={(e) => {
    const next = new Set(selectedIds);
    e.target.checked ? next.add(study.id) : next.delete(study.id);
    setSelectedIds(next);
  }}
  style={{ marginRight: '8px' }}
/>

// Bulk action toolbar (shows when selection > 0):
{selectedIds.size > 0 && (
  <div className="bulk-toolbar">
    <span>{selectedIds.size} selected</span>
    <button onClick={() => handleBulkStatus('included')}>Mark All Included</button>
    <button onClick={() => handleBulkStatus('excluded')}>Mark All Excluded</button>
    <button onClick={() => setSelectedIds(new Set())}>Clear</button>
  </div>
)}
```

```js
const handleBulkStatus = (status) => {
  const updated = studies.map(s => 
    selectedIds.has(s.id) ? { ...s, status } : s
  );
  setStudies(updated);
  saveProgress(updated);
  toast.success(`${selectedIds.size} studies marked as ${status}.`);
  setSelectedIds(new Set());
};
```

**Time estimate:** 2 hours.

**Success criteria:** User can check 10 studies in the sidebar, click "Mark All Excluded," see all 10 update in the list and progress bar, and have the selection cleared.

---

#### P2-C: Add study jump-to navigation in Step5

**Current state:** Step5 shows studies one at a time with Previous/Next buttons. There's no way to jump directly to study 47 of 60, or search for a specific study by title. With 50+ studies, navigating to a specific one requires pressing Next many times.

**Fix:** Add a "Go to study #" input and a study list dropdown (similar to Step4's sidebar):
```jsx
const [jumpTo, setJumpTo] = useState('');

const handleJump = () => {
  const n = parseInt(jumpTo) - 1;
  if (n >= 0 && n < screenedStudies.length) {
    setCurrentIndex(n);
    setJumpTo('');
  }
};
```

Add a compact "Study X of Y — Jump to: [input] [Go]" header below the step badge.

Also add a `<select>` dropdown of all study titles that navigates to the selected study on change.

**Time estimate:** 1 hour.

---

#### P2-D: Data validation before Step6 synthesis

**Current state:** There's no validation at the Step5 → Step6 transition. A user can click "Proceed to Synthesis" with 12 included studies that all have empty effect_size and p_value fields. Step6 then generates a synthesis with no effect data.

**Fix:** On clicking "Proceed to Synthesis" in Step5, validate extracted data:
```js
const validateBeforeSynthesis = () => {
  const extracted = Object.values(extractedData);
  if (extracted.length === 0) {
    toast.error('No extraction data found. Please extract at least one study.');
    return false;
  }
  
  const missingEffectSize = extracted.filter(d => !d.effect_size).length;
  const missingSampleSize = extracted.filter(d => !d.sample_size).length;
  
  const warnings = [];
  if (missingEffectSize > 0) warnings.push(`${missingEffectSize} studies missing effect size`);
  if (missingSampleSize > 0) warnings.push(`${missingSampleSize} studies missing sample size`);
  
  if (warnings.length > 0) {
    // Show warning but allow proceeding
    toast.warning(`Data gaps detected: ${warnings.join(', ')}. You can still proceed, but synthesis may be incomplete.`, {
      duration: 6000,
      action: { label: 'Proceed Anyway', onClick: () => navigate(...) }
    });
    return false; // Wait for confirmation
  }
  return true;
};
```

**Time estimate:** 1 hour.

---

### P3 — Lower Priority

#### P3-A: Write unit tests using existing vitest infrastructure

`vitest`, `@testing-library/react`, and `jsdom` are already in devDependencies. Write first tests for:
- Pure utility functions in `exportUtils.js` (generateBibTeX, generateRIS, generateCSV)
- The papaparse-based CSV parser (after Part 6 P0-A is done)
- `calculateHeterogeneity` (after Part 5 P3-A is done)
- Step4's `filterStudies` logic

**Time estimate:** 2 hours for 10–15 utility tests.

---

#### P3-B: Effect size chart in Step6 (from Part 5 P1-B)

Step5 already captures `effect_size` and `standard_error`. Add a conditional horizontal bar chart in Step6 for studies with parseable numeric effect sizes. See Part 5 P1-B.

**Time estimate:** 2 hours (conditional on at least 3 studies having numeric effect sizes).

---

#### P3-C: PRISMA completeness validator in Step7 (from Part 5 P1-D)

Add a completion percentage bar and per-section status badges to Step7. Guard "Complete Workflow" if completion < 50%. See Part 5 P1-D.

**Time estimate:** 2 hours.

---

## WHAT THE ORIGINAL PART 7 PLAN GOT WRONG

| Original Item | Problem |
|---|---|
| Listed funnel plots, BibTeX, Excel, PDF as "✅ Completed" | None of these are implemented. All are open items from Parts 5–6. |
| "18 tests for CSV parser" | Zero tests exist. The number is fabricated. |
| "P4-A: Mobile responsive — breaks on <1200px" | AppShell.css has 768px breakpoint. Step4Screening.css has both 1024px and 768px breakpoints. Already responsive. |
| "P4-B: No keyboard navigation, no ARIA" | Step4 has full keyboard shortcuts (Y/N/arrows/?) with a `KeyboardShortcutsHelp` component. |
| "P4-C: Batch operations — requires clicking individually" | `handleBatchScreenAll` at line 182 processes all pending studies via real LLM in chunks of 100. Already implemented. |
| "P4-D: No filtering" | Status filter dropdown (all/included/excluded/pending) is at line 451. Pagination at line 444. |
| "P5-B: Workbox already in package.json" | Workbox is NOT in package.json. Only 5 runtime dependencies exist. |
| "60%+ of mobile/tablet users" | Unsupported for systematic review tools, which are overwhelmingly desktop. |
| Proposed 8 new features totaling 18–20 hours | Most were already built or duplicated prior plan items. True new scope is ~7 hours. |

---

## CORRECTED IMPLEMENTATION ORDER

**Fix bugs first (P0 — ~2 hours):**
1. P0-A: Step4 dark CSS remnants (45 min)
2. P0-B: toast.loading persistence (10 min)
3. P0-C: Individual AI suggestion uses real LLM (1 hour)
4. P0-D: Title truncation (5 min)

**Complete unfinished work from Parts 5–6 (P1 — ~10 hours):**
5. P1-B: Step2 localhost URL (5 min)
6. P1-A: Real Excel export via SheetJS (45 min)
7. P1-C: BibTeX/RIS export (45 min)
8. P1-D: Step7 print-to-PDF (1 hour)
9. P1-E: Risk-of-bias chart in Step6 (1.5 hours)
10. P1-I: Fix Step7 hardcoded study count (30 min)
11. P1-F: Settings inputs functional (1.5 hours)
12. P1-G: Project name input (1 hour)
13. P1-H: PubMed search UI in Step3 (3 hours)

**New genuine features (P2 — ~5 hours):**
14. P2-A: Text search in Step4 (45 min)
15. P2-B: Manual multi-select bulk actions (2 hours)
16. P2-C: Study jump-to in Step5 (1 hour)
17. P2-D: Data validation before synthesis (1 hour)

**Lower priority (P3 — ~6 hours if P2 complete):**
18. P3-A: Unit tests (2 hours)
19. P3-B: Effect size chart in Step6 (2 hours)
20. P3-C: PRISMA completeness validator (2 hours)

**Corrected total: ~23 hours** across all priority levels. The original claimed 18–20 hours, but most of that was for features already built. The true remaining scope (including carryover from Parts 5–6) is actually higher.

---

## FILE STATUS TABLE (PART 7 SCOPE)

| File | Status | Part 7 Action |
|---|---|---|
| `Step4Screening.css` | ❌ Dark-theme CSS remnants (navy textarea, invisible borders) | Replace rgba dark values with CSS variables (P0-A) |
| `Step4Screening.jsx` | ❌ toast.loading never dismissed | Use toast ID pattern (P0-B) |
| `AIAssistedScreening.jsx` | ❌ Individual AI suggestion uses keyword heuristic | Replace with real `/api/screen-with-ai` call (P0-C) |
| `Step4Screening.jsx` | ❌ Unconditional `...` on all titles | Conditional truncation (P0-D) |
| `Step2SearchStrategy.jsx` | ❌ Hardcoded localhost URL (Part 5 P0-A) | Change to `/api/...` (P1-B) |
| `utils/exportUtils.js` | ❌ Excel button produces TSV (Part 5 P0-B) | Install SheetJS, fix function (P1-A) |
| `Step6SynthesisReport.jsx` | ⚠️ No BibTeX/RIS export (Part 5 P2-A) | Add export functions + buttons (P1-C) |
| `Step7Reporting.jsx` | ⚠️ No PDF export (Part 5 P1-C) | Print-to-PDF button + @media print (P1-D) |
| `Step6SynthesisReport.jsx` | ⚠️ RoB data exists, no chart (Part 5 P1-A) | Add bias distribution chart (P1-E) |
| `Step7Reporting.jsx` | ❌ Hardcoded `includedStudyCount: 0` (Part 5 P0-C) | Read from localStorage (P1-I) |
| `Settings.jsx` | ❌ All inputs disabled (Part 6 P0-F) | Wire to state + localStorage (P1-F) |
| `MetaAnalysisFlowHome.jsx` | ❌ All projects named "Review {date}" (Part 6 P0-D) | Add name input (P1-G) |
| `Step3ImportResults.jsx` | ⚠️ No PubMed search UI (Part 6 P1-A) | Add search tab (P1-H) |
| `Step4Screening.jsx` | ⚠️ No text search in sidebar | Add search input (P2-A) |
| `Step4Screening.jsx` | ⚠️ No manual multi-select | Add checkboxes + bulk toolbar (P2-B) |
| `Step5DataExtraction.jsx` | ⚠️ No jump-to navigation | Add jump input + study dropdown (P2-C) |
| `Step5DataExtraction.jsx` | ⚠️ No validation before synthesis | Add field completeness check (P2-D) |
| `utils/*.test.js` | ⚠️ Zero tests despite vitest installed | Write utility tests (P3-A) |
| `App.jsx` | ✅ All routes lazy-loaded | No action |
| `AppShell.css` | ✅ Mobile responsive at 768px breakpoint | No action |
| `Step4Screening.css` | ✅ Has 1024px + 768px breakpoints (after P0-A fixes) | Fix dark values (P0-A only) |

---

*Last updated: 2026-06-15. All findings grounded in direct source file reads.*
