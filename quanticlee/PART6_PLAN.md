# QUANTICLE COMPREHENSIVE REBUILD PLAN: PART 6
## Production Hardening & Remaining Gaps — Evidence-Based, Corrected

**Evidence basis:** Full reads of `Projects.jsx` (207 lines), `MetaAnalysisFlowHome.jsx` (110 lines), `Step3ImportResults.jsx` (full), `DataHub.jsx` (60 lines partial), `Settings.jsx` (57 lines), `App.jsx` (92 lines), `server/index.js` (Crossref line 2597, PubMed lines 2688–2750), `package.json` (devDependencies audit)

---

## EXECUTIVE SUMMARY — CORRECTED STATE BEFORE PART 6

| Original Plan Claim | Actual State |
|---|---|
| "All persistence is localStorage — no project listing" | ❌ Partially wrong. `Projects.jsx` is a **fully implemented** 207-line project list with progress bars, Continue, and Delete. `MetaAnalysisFlowHome` saves to the `quanticle_projects` index on every new project. |
| "P1-B: `/api/search-pubmed` returns mock data" | ❌ Wrong. Server lines 2712–2750: **real NCBI ESearch + ESummary calls**. `/api/fetch-metadata-from-crossref` at line 2597: real CrossRef API. Neither is mock. |
| "P1-C: No automatic metadata fetching — add `/api/enrich-dois`" | ❌ Partially wrong. Single-DOI endpoint `/api/fetch-metadata-from-crossref` already exists and calls the real CrossRef API. What's missing is a batch wrapper and the client UI to invoke it from Step3. |
| "P2-D: Settings.jsx exists but is empty" | ❌ Wrong. Settings.jsx is 57 lines with Account (Full Name, Email) and Workspace (Workspace Name, Tier) sections, a "Need Help?" card, and proper layout. All inputs are `disabled` — but not empty. |
| "App.jsx: all routes eager-loaded (no lazy/Suspense)" | ❌ Wrong. `App.jsx` lines 15–28 use `lazy(() => import(...))` + `Suspense` for all 7 Step pages, ProtocolGenerator, SimulationAssistant, DataHub, Settings, and LegacyAI. Code splitting is **already done**. |
| "DataHub: Active projects hardcoded to 0" (Part 4 audit) | ❌ Wrong. `DataHub.jsx` lines 28–29: `const projectIndex = JSON.parse(localStorage.getItem('quanticle_projects') \|\| '[]'); setProjectCount(projectIndex.length)`. It reads dynamically from the index. |
| "P3-A: Install Jest + React Testing Library" | ❌ Wrong. `package.json` devDependencies already include `vitest ^2.1.6`, `@testing-library/react ^15.1.0`, `jsdom ^24.4.0`, `@vitest/ui ^2.1.6`. The test infrastructure is set up. There are just no tests written yet. |
| "P2-B Part 5: Step3 has no duplicate detection" | ❌ Wrong. `Step3ImportResults.jsx` lines 199–231: duplicate detection by DOI and study ID is **already implemented**, with user notification. This was a false claim in Part 5 as well. |

---

## NEW BUGS FOUND (NOT IN ANY PRIOR PLAN)

### Bug 1: Step3 CSV parser breaks on commas inside quoted fields

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step3ImportResults.jsx` lines 161, 175

**Evidence:**
```js
// Line 161 — header parsing:
const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());

// Line 175 — row parsing:
const parts = lines[i].split(',').map((p) => p.trim());
```

This is naive CSV splitting. The standard PubMed export CSV wraps fields in quotes when they contain commas — which happens constantly in abstracts, author lists (`"Smith, J., Jones, K."`), and titles with sub-clauses. Splitting on bare commas means `"Smith, J., Jones, K."` becomes four tokens instead of one, misaligning every subsequent column.

No CSV parsing library is installed (`package.json` has 5 dependencies: lucide-react, react, react-dom, react-router-dom, recharts, sonner). papaparse is not present.

**Real-world impact:** Any PubMed or Scopus CSV with quoted author fields or abstract text corrupts the import — wrong authors, truncated titles, misaligned years. This is the most likely bug to affect every new user on first import.

**Fix:** Install papaparse:
```bash
npm install papaparse
```

Replace the naive parser in `processFile`:
```js
import Papa from 'papaparse';

const result = Papa.parse(text, { header: true, skipEmptyLines: true, trim: true });
const headers = result.meta.fields.map(h => h.toLowerCase());
const records = result.data.map((row, i) => ({
  id: `${selectedDatabase}_${i}`,
  title: row.title || row.Title || `Study ${i + 1}`,
  authors: row.authors || row.Authors || row.author || 'Unknown',
  year: row.year || row['publication year'] || row.Year || '',
  journal: row.journal || row.Journal || row['source title'] || '',
  abstract: row.abstract || row.Abstract || '',
  doi: row.doi || row.DOI || '',
  database: selectedDatabase,
  status: 'pending',
  notes: '',
}));
```

The case-insensitive field lookup also handles PubMed (`Author`) vs Scopus (`Authors`) vs Web of Science (`Publication Year`) naming differences.

**Time estimate:** 1 hour (install + replace parser + test with a real PubMed export).

---

### Bug 2: Step3 shows duplicate-detection success as error (red text)

**File:** `Step3ImportResults.jsx` lines 219–220

**Evidence:**
```js
if (duplicates.length > 0) {
  setError(`${duplicates.length} duplicate(s) skipped. ${uniqueRecords.length} new studies added.`);
}
```

`setError` renders in the error display — red text. The user sees "23 duplicate(s) skipped. 47 new studies added." in red, which looks like a failure when it's actually a successful deduplication. Sonner is already imported in App.jsx and available via the toast wrapper.

**Fix:**
```js
import { toast } from 'sonner';

if (duplicates.length > 0) {
  toast.info(`${duplicates.length} duplicates skipped. ${uniqueRecords.length} new studies added.`);
  // Do NOT call setError here
}
```

**Time estimate:** 10 minutes.

---

### Bug 3: Step3 passes invalid props to Card

**File:** `Step3ImportResults.jsx` lines 272, 287

**Evidence:**
```jsx
<Card variant="light" padding="lg" className="instructions-card">
<Card variant="default" padding="lg" className="upload-card">
```

`Card.jsx` (confirmed in Part 3 audit) accepts only `children`, `variant`, and `noBorder`. It does NOT accept `padding` or `variant="light"`. These props are silently ignored, so the cards render without the intended padding.

**Fix:** Remove the invalid props:
```jsx
<Card className="instructions-card">
<Card className="upload-card">
```

And add padding via CSS in `Step3ImportResults.css`:
```css
.instructions-card, .upload-card { padding: var(--space-6); }
```

**Time estimate:** 10 minutes.

---

### Bug 4: Projects have no name — every project is "Review {date}"

**File:** `MetaAnalysisFlowHome.jsx` line 17

**Evidence:**
```js
const projectMeta = {
  id: projectId,
  name: `Review ${new Date().toLocaleDateString()}`,  // hardcoded!
  ...
};
```

Every project gets `"Review 6/15/2026"`. A user who creates three projects on the same day sees three identically named cards in Projects.jsx with no way to distinguish them.

**Fix:** Show a name input before navigating to Step 1:
```jsx
const [projectName, setProjectName] = useState('');
const [showNameModal, setShowNameModal] = useState(false);

// On "Guided Workflow" click:
setShowNameModal(true);

// In the modal/form:
<input
  value={projectName}
  onChange={(e) => setProjectName(e.target.value)}
  placeholder="e.g., Antidepressants for Anxiety — RCTs 2000–2024"
  autoFocus
/>
<Button onClick={startGuidedWorkflow}>Start Review →</Button>
```

Then in `startGuidedWorkflow`:
```js
name: projectName.trim() || `Review ${new Date().toLocaleDateString()}`,
```

**Time estimate:** 1 hour (modal UI + name persistence).

---

### Bug 5: Projects.jsx delete uses `window.confirm()`

**File:** `Projects.jsx` line 64

**Evidence:**
```js
if (window.confirm('Are you sure you want to delete this project? This cannot be undone.')) {
```

`window.confirm` is a browser-native blocking dialog — inconsistent with the rest of the app's toast pattern, and blocked in many modern browser environments.

**Fix:** Replace with a two-step UI pattern using Sonner's action toast:
```js
import { toast } from 'sonner';

const handleDeleteProject = (projectId, projectName) => {
  toast.warning(`Delete "${projectName}"?`, {
    description: 'This cannot be undone.',
    action: {
      label: 'Delete',
      onClick: () => confirmDelete(projectId),
    },
    cancel: { label: 'Cancel' },
  });
};
```

**Time estimate:** 30 minutes.

---

### Bug 6: Projects.jsx delete loop removes the same key 7 times

**File:** `Projects.jsx` lines 74–77

**Evidence:**
```js
for (let i = 1; i <= 7; i++) {
  localStorage.removeItem(`${projectId}:ma_workflow_state`);  // same key, 7x
  localStorage.removeItem(`${projectId}:quanticle_ai_mode`); // same key, 7x
}
```

The loop iterates 7 times but deletes the exact same two keys in every iteration. Nothing step-specific is cleaned up. The `ma_workflow_state` key is removed correctly on the first iteration, but the subsequent 6 are no-ops.

**Fix:** Remove the loop entirely:
```js
// Remove all project data
localStorage.removeItem(`project_meta:${projectId}`);
localStorage.removeItem(`${projectId}:ma_workflow_state`);
localStorage.removeItem(`${projectId}:quanticle_ai_mode`);
```

**Time estimate:** 5 minutes.

---

### Bug 7: Settings.jsx — all inputs permanently disabled

**File:** `Settings.jsx` lines 17, 21, 23, 35, 38

**Evidence:**
```jsx
<input type="text" placeholder="Your name" className="..." disabled />
<input type="email" placeholder="your@email.com" className="..." disabled />
<button className="... bg-blue-600 text-white ..." disabled>Save Changes</button>
<input type="text" placeholder="My Workspace" className="..." disabled />
<select className="..." disabled><option>Private (Free)</option>...</select>
```

Every interactive element is `disabled`. The page renders a convincing UI that does nothing. There are no `useState` hooks, no `onChange` handlers, no localStorage reads or writes.

**Fix:** Wire inputs to state and localStorage:
```js
const SETTINGS_KEY = 'quanticle_settings';

const [name, setName] = useState('');
const [email, setEmail] = useState('');
const [workspace, setWorkspace] = useState('');

useEffect(() => {
  const saved = localStorage.getItem(SETTINGS_KEY);
  if (saved) {
    const s = JSON.parse(saved);
    setName(s.name || '');
    setEmail(s.email || '');
    setWorkspace(s.workspace || '');
  }
}, []);

const handleSave = () => {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ name, email, workspace }));
  toast.success('Settings saved.');
};
```

Remove all `disabled` attributes. Wire `onChange` handlers. Replace the `disabled` button click handler with `handleSave`.

**Time estimate:** 1.5 hours (state wiring + localStorage + toast + remove all `disabled` attributes).

---

### Bug 8: Settings.jsx uses raw Tailwind classes inconsistent with design system

**File:** `Settings.jsx` lines 4–54

**Evidence:** `bg-white`, `border-slate-200`, `text-slate-900`, `text-slate-600`, `text-slate-700`, `bg-blue-600`, `hover:bg-blue-700`, `bg-blue-50`, `border-blue-200` — none of these use CSS variables. The Part 2 migration moved the codebase to `var(--color-*)` tokens.

**Fix:** Replace with CSS variable equivalents:
- `bg-white` → `background: var(--background)`
- `border-slate-200` → `border: 1px solid var(--border)`
- `text-slate-900` → `color: var(--foreground)`
- `bg-blue-600` → `background: var(--accent)`
- `bg-blue-50` → `background: var(--surface-elevated)` or just inline style

**Time estimate:** 45 minutes.

---

## ARCHITECTURE SCOPE CORRECTION

### P0-A and P0-B (PostgreSQL + Auth) — NOT Part 6 Sprint Items

The original plan estimates "P0-A: PostgreSQL migration — 6 hours" and "P0-B: Auth — 3 hours." These estimates are off by roughly 10×.

**What PostgreSQL migration actually requires:**
- Schema design: `users`, `projects`, `workflow_states`, `extracted_data`, `screening_decisions`, `sessions` (6 tables minimum)
- Migration scripts
- 15+ new server endpoints (CRUD for each entity)
- Rewrite every `localStorage.getItem/setItem` call across Steps 1–7, Projects.jsx, MetaAnalysisFlowHome.jsx, DataHub.jsx, Step4, Step5 (estimated ~80 call sites)
- Auth middleware wired to every existing endpoint
- Client-side auth state (login guard on every route)
- Session management (token refresh, logout)
- A PostgreSQL instance (local dev + deployed)

Realistic estimate: **60–100 hours**. This is not "Part 6" — it's a v2.0 platform rewrite.

**What authentication actually requires:**
- Signup page + form validation
- Login page
- JWT generation + bcrypt (server)
- Token storage (httpOnly cookie or localStorage — each has security tradeoffs)
- Protected route wrapper (client)
- Auth middleware on all server endpoints
- Password reset flow (email + token — requires an email provider)
- Session expiry handling

Realistic estimate: **25–40 hours** (and must come AFTER database migration, because auth is pointless without server-side user data).

**Verdict:** Mark both as **v2.0 Architecture Goals**, not sprint backlog items. They require dedicated planning, a PostgreSQL instance, an email provider, and a security review before shipping. Don't estimate them in hours alongside UI bugs.

Similarly, **P1-A (collaboration/sharing)** and **P3-C (audit logging)** require the database first. Remove them from Part 6.

---

## PART 6 REALISTIC BACKLOG

### P0 — Bugs (Total: ~4 hours)

| Item | File | Time |
|---|---|---|
| P0-A: Fix Step3 CSV parser (install papaparse) | Step3ImportResults.jsx | 1 hour |
| P0-B: Fix duplicate success shown as error | Step3ImportResults.jsx line 219 | 10 min |
| P0-C: Fix Step3 invalid Card props | Step3ImportResults.jsx lines 272, 287 | 10 min |
| P0-D: Fix project name hardcoded "Review {date}" | MetaAnalysisFlowHome.jsx line 17 | 1 hour |
| P0-E: Fix Projects.jsx delete loop | Projects.jsx lines 74–77 | 5 min |
| P0-F: Fix Settings all inputs disabled | Settings.jsx | 1.5 hours |

---

### P1 — High-Impact Features (Total: ~6 hours)

#### P1-A: Add PubMed direct search UI in Step3

**Current state:** `/api/search-pubmed` is fully implemented (real NCBI ESearch + ESummary, lines 2688–2810). `/api/fetch-abstract-from-pubmed` (EFetch) also exists. There is NO client UI to use these endpoints.

Step3 currently only accepts CSV file uploads. A researcher who wants to search PubMed from within the app must use PubMed's website, export a CSV, and import that CSV. But the server already has the search capability.

**Fix — add a "Search PubMed" tab in Step3:**

```jsx
const [searchMode, setSearchMode] = useState('upload'); // 'upload' | 'pubmed'
const [pubmedQuery, setPubmedQuery] = useState('');
const [pubmedMaxResults, setPubmedMaxResults] = useState(20);
const [pubmedResults, setPubmedResults] = useState([]);
const [pubmedLoading, setPubmedLoading] = useState(false);

const handlePubMedSearch = async () => {
  setPubmedLoading(true);
  const res = await fetch('/api/search-pubmed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: pubmedQuery, maxResults: pubmedMaxResults }),
  });
  const data = await res.json();
  setPubmedResults(data.results || []);
  setPubmedLoading(false);
};

const handleImportPubMedResults = () => {
  // Map PubMed result format to importedResults format, deduplicate, save to state + localStorage
  const mapped = pubmedResults.map((r, i) => ({
    id: `pubmed_${r.pmid || i}`,
    title: r.title,
    authors: r.authors,
    year: r.year,
    journal: r.journal,
    abstract: r.abstract || '',
    doi: r.doi || '',
    pmid: r.pmid || '',
    database: 'pubmed',
    status: 'pending',
    notes: '',
  }));
  // ... then same deduplication logic and localStorage save as the CSV path
};
```

The server caps results at 50 (line 2707). Add a note: "For comprehensive searches (>50 results), export from PubMed directly and import via CSV."

**Time estimate:** 3 hours.

**Success criteria:** User types "metformin type 2 diabetes RCT" in Step3, clicks Search, sees 20 PubMed results with titles/authors/years, clicks "Import All", and proceeds to Step4 with those studies.

---

#### P1-B: Add DOI batch enrichment UI in Step3

**Current state:** `/api/fetch-metadata-from-crossref` (server line 2576) accepts a single DOI and returns title, authors, year, journal, publisher from the real CrossRef API. There is no client UI to use it.

A researcher who imports a CSV with only DOIs (no titles/authors) currently sees empty title/author fields. The metadata is available — it just isn't fetched.

**Fix — add "Enrich from CrossRef" button after CSV import:**

```jsx
const handleEnrichDOIs = async () => {
  const studiesWithDOI = importedResults.filter(s => s.doi && !s.title);
  if (studiesWithDOI.length === 0) {
    toast.info('No studies with missing metadata found.');
    return;
  }

  toast.info(`Enriching ${studiesWithDOI.length} studies from CrossRef...`);

  // Sequential requests with 100ms delay to avoid rate limiting
  const enriched = [...importedResults];
  for (const study of studiesWithDOI) {
    try {
      const res = await fetch(`/api/fetch-metadata-from-crossref?doi=${encodeURIComponent(study.doi)}`);
      if (res.ok) {
        const data = await res.json();
        const idx = enriched.findIndex(s => s.id === study.id);
        if (idx >= 0) {
          enriched[idx] = {
            ...enriched[idx],
            title: data.title || enriched[idx].title,
            authors: data.authors?.join(', ') || enriched[idx].authors,
            year: data.year || enriched[idx].year,
            journal: data.journal || enriched[idx].journal,
          };
        }
      }
      await new Promise(r => setTimeout(r, 100)); // rate limit courtesy delay
    } catch (e) {
      console.warn(`CrossRef lookup failed for DOI: ${study.doi}`);
    }
  }

  setImportedResults(enriched);
  // Save to localStorage
  const saved = localStorage.getItem(getStorageKey('ma_workflow_state'));
  const state = saved ? JSON.parse(saved) : {};
  state.importedResults = enriched;
  localStorage.setItem(getStorageKey('ma_workflow_state'), JSON.stringify(state));
  toast.success('Metadata enriched from CrossRef.');
};
```

Show this button only when imported results have DOIs but missing titles.

**Time estimate:** 2 hours.

**Success criteria:** After importing a CSV with DOIs but no titles, clicking "Enrich from CrossRef" fills in titles, authors, and journals for all studies with valid DOIs.

---

#### P1-C: Add project description/notes to MetaAnalysisFlowHome and Projects.jsx

**Current state:** Projects only store `name`, `createdAt`, `updatedAt`, `lastStep`. No description, no review question, no notes.

When a user opens their Projects list and sees "Review 6/15/2026 (Step 4 of 7)", they have no context about what that review is about without clicking Continue.

**Fix — add optional description field alongside P0-D's name input:**

```js
// MetaAnalysisFlowHome — project creation:
const projectMeta = {
  id: projectId,
  name: projectName.trim() || `Review ${new Date().toLocaleDateString()}`,
  description: projectDescription.trim() || '',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};
```

Show in Projects.jsx:
```jsx
{project.description && (
  <p style={{ color: '#666666', fontSize: '0.875rem', marginBottom: '0.75rem', fontStyle: 'italic' }}>
    {project.description}
  </p>
)}
```

**Time estimate:** 30 minutes.

---

### P2 — Polish (Total: ~2 hours)

#### P2-A: Migrate Settings.jsx to CSS variables

Covered in Bug 8 above — replace all raw Tailwind color classes. ~45 minutes.

#### P2-B: Replace Projects.jsx window.confirm with toast

Covered in Bug 5 above. ~30 minutes.

#### P2-C: Write first unit tests using existing infrastructure

**Current state:** `vitest`, `@testing-library/react`, `jsdom`, and `@vitest/ui` are all in `devDependencies`. `package.json` has `"test": "vitest"` script. No tests exist yet despite the infrastructure being ready.

**What to test:**
Start with pure utility functions that have known inputs/outputs:
- `generateBibTeX` and `generateRIS` (from Part 5 P2-A)
- `calculateHeterogeneity` (from Part 5 P3-A)  
- The papaparse-based CSV parser (after P0-A)
- The duplicate detection logic (extract from Step3 into a pure function)

```js
// utils/__tests__/exportUtils.test.js
import { describe, it, expect } from 'vitest';
import { generateBibTeX } from '../exportUtils';

describe('generateBibTeX', () => {
  it('formats a single study correctly', () => {
    const study = { id: 'smith2020', title: 'Effect of X on Y', authors: 'Smith J', year: '2020', journal: 'NEJM', doi: '10.1056/x' };
    const bib = generateBibTeX([study]);
    expect(bib).toContain('@article{smith2020');
    expect(bib).toContain('title = {Effect of X on Y}');
    expect(bib).toContain('doi = {10.1056/x}');
  });
});
```

**Time estimate:** 2 hours for 10–15 tests covering the utility layer.

---

## WHAT THE ORIGINAL PART 6 PLAN GOT WRONG

| Original Item | Problem |
|---|---|
| "P1-B: PubMed/Crossref returns mock data" | Both call real APIs. Not mock. The gap is no client UI for them. |
| "P1-C: No auto-enrichment — add /api/enrich-dois" | Single-DOI endpoint exists. Gap is batch UI wrapper in Step3. |
| "P2-D: Settings is empty" | 57-line form with Account + Workspace sections. Not empty — just disabled. |
| "P0: No project listing" (implied) | Projects.jsx is 207 lines with full list, progress bars, Continue, Delete. |
| "App.jsx routes eager-loaded" | All Step pages and heavy pages use `lazy()`. Code splitting done. |
| "DataHub Active projects hardcoded to 0" | Reads from localStorage `quanticle_projects` index. Dynamic. |
| "P3-A: Install Jest + React Testing Library" | vitest + @testing-library/react + jsdom already in devDependencies. Just write tests. |
| "Step3 has no duplicate detection" (from Part 5 P2-B) | Fully implemented with DOI + ID check and user notification. |
| "P0-A: PostgreSQL migration — 6 hours" | 60–100 hour rewrite. Not a sprint item. |
| "P0-B: Auth — 3 hours" | 25–40 hours after DB migration. Not a sprint item. |
| "P1-A: Collaboration" | Requires database + auth. Cannot be done with localStorage. |
| "P3-C: Audit logging" | Requires database. Cannot be done with localStorage. |

---

## CORRECTED TOTAL ESTIMATE

| Priority | Items | Hours |
|---|---|---|
| P0 — Bug fixes | CSV parser, error display, Card props, project name, delete loop, Settings disabled | ~4 hours |
| P1 — Features | PubMed search UI, CrossRef enrichment UI, project description | ~6 hours |
| P2 — Polish | Settings CSS variables, delete toast, unit tests | ~3 hours |
| **Part 6 total** | | **~13 hours** |
| **v2.0 (future)** | PostgreSQL + Auth + Collaboration | **~130 hours** |

The original plan said 43 hours for Part 6. The 30-hour delta is: 9 hours for a database migration that's actually 100 hours, and 21 hours for features that either already exist or require the database first.

---

## FILE STATUS TABLE

| File | Status | Part 6 Action |
|---|---|---|
| `Step3ImportResults.jsx` | ❌ Naive CSV parser corrupts imports | Replace with papaparse (P0-A) |
| `Step3ImportResults.jsx` | ❌ Duplicate success shown as error | Switch to `toast.info()` (P0-B) |
| `Step3ImportResults.jsx` | ❌ Invalid Card props | Remove `padding="lg"` (P0-C) |
| `Step3ImportResults.jsx` | ⚠️ No PubMed search UI | Add search tab calling `/api/search-pubmed` (P1-A) |
| `Step3ImportResults.jsx` | ⚠️ No CrossRef enrichment UI | Add "Enrich" button calling `/api/fetch-metadata-from-crossref` (P1-B) |
| `MetaAnalysisFlowHome.jsx` | ❌ Project name hardcoded | Add name input on creation (P0-D) |
| `MetaAnalysisFlowHome.jsx` | ⚠️ No project description | Add description field (P1-C) |
| `Projects.jsx` | ❌ Delete uses `window.confirm()` | Replace with toast action (P2-B) |
| `Projects.jsx` | ❌ Delete loop removes same key 7x | Remove loop (P0-E) |
| `Projects.jsx` | ✅ Full project list implemented | No action needed |
| `Settings.jsx` | ❌ All inputs disabled | Wire to state + localStorage (P0-F) |
| `Settings.jsx` | ❌ Raw Tailwind classes | Migrate to CSS variables (P2-A) |
| `App.jsx` | ✅ All routes lazy-loaded | No action needed |
| `DataHub.jsx` | ✅ Project count reads from index | No action needed |
| `server/index.js` | ✅ PubMed + CrossRef endpoints real | No action needed |
| `utils/` | ⚠️ Zero tests despite vitest installed | Write first unit tests (P2-C) |
| `package.json` | ⚠️ No papaparse | `npm install papaparse` (P0-A) |

---

*Last updated: 2026-06-15. All findings grounded in direct source file reads.*
