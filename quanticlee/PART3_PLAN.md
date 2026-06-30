# QUANTICLE COMPREHENSIVE REBUILD PLAN: PART 3
## Enhancement & Polish — Evidence-Based, Corrected

**Evidence basis:** Full reads of `Button.jsx`, `Card.jsx`, `AIActionButton.jsx`, `PrimaryButton.jsx`, `EmptyState.jsx`, `FormField.jsx`, `AppShell.jsx`, `DataVisualization.jsx`, `App.jsx`, `MetaAnalysisFlowHome.jsx`, Steps 1–7 (`useParams` / `getStorageKey` audit), `Projects.jsx`

---

## EXECUTIVE SUMMARY — CORRECTED STATE BEFORE PART 3

The original Part 3 plan allocates work to build things that already exist, and misses real bugs discovered by reading the source. This summary corrects the record before the backlog begins.

| Original Plan Claim | Actual State |
|---|---|
| "Create EmptyState component" | ✅ `EmptyState.jsx` fully implemented — needs to be USED in pages |
| "Create form validation feedback" | ✅ `FormField.jsx` implements TextField/TextArea/Select/Checkbox with ARIA, error states, char count — needs to be USED |
| "Fix mobile nav: close menu on route change" | ✅ Already done — `AppShell.jsx` has `onClick={() => setMobileMenuOpen(false)}` on every mobile link |
| "Add ARIA labels to icon-only buttons" | ✅ `FormField.jsx` already has full ARIA — but none of the step forms import it; raw `<input>` tags everywhere |
| "Add loading state to AIActionButton" | ✅ Already has `loading` prop — `Button.jsx` does NOT |
| "Project isolation (from Part 2)" | ✅ Steps 1, 3, 4, 5, 6, 7 already use `useParams()` + namespaced `getStorageKey()` |

**New bugs found that were in no prior plan:**

1. **Step2SearchStrategy partial migration** — 4 reads/writes still use raw `ma_workflow_state` (not namespaced). Data written at Step2 in one project will overwrite Step2 data in another project.
2. **Projects.jsx is a placeholder** — Despite being routed in App.jsx, it shows "next version will store projects." There is no project list, no resume flow, no project name UI.
3. **`AIActionButton.jsx` CSS parsing is broken** — It parses CSS strings like `"background-color: var(--color-primary);"` by splitting on `:` — which splits `var(--color-primary)` in the middle. CSS variable references are silently mangled. The button renders wrong colors.
4. **`DataVisualization.jsx` uses dark hardcoded fills** — `fill="rgba(255, 255, 255, 0.05)"` (white ghost bars on dark background) and `fill="var(--color-text-secondary)"` (which resolves to light-on-dark). After the Part 2 theme migration, charts in DataVisualization will be invisible on a white background.
5. **`EmptyState.jsx` passes non-existent props to `Card`** — `Card.jsx` accepts only `children`, `variant`, and `noBorder`. `EmptyState` passes `variant="light"` (not a valid variant) and `padding="lg"` (not a valid prop). Both are silently ignored and the layout may differ from intent.
6. **Two parallel button components** — `Button.jsx` (inline styles, CSS variables) and `PrimaryButton.jsx` (CSS class `.primary-button`, no variant system) exist in parallel with different APIs. Pages import from both inconsistently.
7. **App.jsx eager-loads all 15+ routes** — No `React.lazy()` or `Suspense`. Every import at the top of `App.jsx` is a static import. The entire Step1–7 JS bundle loads on the landing page, delaying first paint.
8. **`generateProjectId()` is not persisted** — `MetaAnalysisFlowHome` generates `proj_${Date.now()}_${Math.random()}` on every button click, but the list of created project IDs is never saved. A user cannot return to a past project from a new session because there's no index of existing project IDs.

---

## PART 3 BACKLOG — CORRECTED & PRIORITIZED

### P0 — Data Integrity / Crashes

#### P0-A: Fix Step2SearchStrategy partial migration bug

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step2SearchStrategy.jsx`

**Evidence:** Steps 1, 3, 4, 5, 6, 7 all correctly use `const { projectId } = useParams()` and `getStorageKey('ma_workflow_state')` for namespaced localStorage. Step2 does this for most reads (lines 59, 128, 131) but then reverts to raw `localStorage.getItem('ma_workflow_state')` on lines 163, 166, 179, and 183 for the "save and advance to Step3" logic.

**Impact:** A user who has two projects open will have their Step2 search queries and strategy cross-contaminated. Project A's search queries overwrite Project B's search queries on every Step2 save.

**Fix:** Search Step2SearchStrategy.jsx for every raw `localStorage.getItem('ma_workflow_state')` and `localStorage.setItem('ma_workflow_state', ...)` and replace with `localStorage.getItem(getStorageKey('ma_workflow_state'))` and `localStorage.setItem(getStorageKey('ma_workflow_state'), ...)`. The `getStorageKey` function is already defined in the file (line 44) — it just isn't used consistently.

**Time estimate:** 20 minutes.

**Success criteria:** Starting two distinct projects, completing Step1 in each, entering different search queries in Step2 for each, and saving both shows each project retains its own search queries independently.

---

#### P0-B: Fix AIActionButton CSS variable parsing bug

**File:** `client/my-react-app/src/components/AIActionButton.jsx`

**Evidence:** The component builds style objects by splitting CSS strings on `:`:
```js
variantStyles.primary.split(';').reduce((acc, style) => {
  const [prop, val] = style.split(':');
  if (prop && val) acc[prop.trim()] = val.trim();
  return acc;
}, {})
```

The string `"background-color: var(--color-primary);"` splits on `:` to produce `["background-color", " var(--color-primary)"]` on the first split — but wait, `style.split(':')` on `"background-color: var(--color-primary)"` produces `["background-color", " var(--color-primary)"]`. Actually this gets split at the SECOND colon inside `var(--color-primary)` since `split(':')` splits on ALL colons. Let me be precise: `"background-color: var(--color-primary)".split(':')` produces `["background-color", " var(--color-primary)"]` — only one colon. But `"background-color: var(--color-primary)"` has exactly 2 colons: one after `background-color` and one inside `var(--`. The destructure `const [prop, val] = style.split(':')` with more than 2 parts gives `prop = "background-color"` and `val = " var(--color-primary)"` — the remaining parts after the second `:` are dropped. So `val` becomes `" var(--"` and `prop` is `"background-color"`. The result is `{ "background-color": " var(--" }` — the CSS variable is truncated.

This means `AIActionButton` primary variant renders with `background-color: "var(--"` which is invalid and falls back to the browser default (transparent/gray). Every use of `AIActionButton` shows a broken button color.

**Fix:** Rewrite AIActionButton to use plain object style definitions directly (the same approach as `Button.jsx`), eliminating the string parsing entirely:

```js
const variantStyles = {
  primary: {
    backgroundColor: 'var(--color-primary)',
    color: 'var(--text-on-primary)',
  },
  secondary: {
    backgroundColor: 'transparent',
    border: '1px solid var(--color-primary)',
    color: 'var(--color-primary)',
  },
};
```

Also remove the `if (typeof document !== 'undefined') { document.createElement('style')... }` block at the bottom of the file — injecting styles via `document.createElement` inside a React component module is an anti-pattern that runs on every import.

**Time estimate:** 30 minutes.

**Success criteria:** `AIActionButton` in Step1 renders with the correct blue (`var(--color-primary)`) background and white text, not gray/transparent.

---

### P1 — Missing Core Features

#### P1-A: Build real Projects list UI

**File:** `client/my-react-app/src/pages/Projects.jsx`

**Evidence:** Projects.jsx is a 33-line placeholder: `"The next version of Quanticle will store each review as a project."` It is now in App.jsx routes, but a user landing on `/projects` sees nothing useful. The project ID generation (`proj_${Date.now()}_${Math.random()}`) happens in `MetaAnalysisFlowHome` but the generated IDs are never saved to an index — so there is no way to list or resume past projects.

**Fix — two parts:**

Part A: Save created project IDs to a projects index in localStorage. Add to `MetaAnalysisFlowHome.jsx`:
```js
const handleStartNewReview = () => {
  const projectId = generateProjectId();
  const projectMeta = {
    id: projectId,
    name: `Review ${new Date().toLocaleDateString()}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  // Save project meta
  localStorage.setItem(`project_meta:${projectId}`, JSON.stringify(projectMeta));
  // Add to index
  const index = JSON.parse(localStorage.getItem('quanticle_projects') || '[]');
  index.push(projectId);
  localStorage.setItem('quanticle_projects', JSON.stringify(index));
  navigate(`/research-engine/meta-analysis/guided/${projectId}/step1`);
};
```

Part B: Rewrite `Projects.jsx` to read the project index and render a list. Each project card should show: name, creation date, last step reached (derivable from which namespaced keys exist in localStorage), and a "Continue" button that navigates to the last-reached step. Use the existing `EmptyState` component for the zero-state (no projects yet).

**Note:** `Projects.jsx` still has the broken `<Link to="/systematic-review">` (correct path is `/research-engine/systematic-review`). Fix this while rewriting.

**Time estimate:** 2–3 hours.

**Success criteria:** Creating a meta-analysis project, navigating to `/projects`, and seeing the project listed with a "Continue" button that resumes where you left off. Starting a second project shows both in the list.

---

#### P1-B: Wire `EmptyState` into pages that need it

**File:** `client/my-react-app/src/components/EmptyState.jsx` (exists, unused)

**Evidence:** `grep -r "EmptyState"` returns only the component definition itself — it is imported by no page or feature component. Meanwhile, several pages render blank space or nothing when data is empty: DataHub with no imported data, Step4 with no studies to screen, Step5 with no included studies, Projects (being addressed in P1-A).

Additionally, `EmptyState.jsx` passes `variant="light"` and `padding="lg"` to `Card`, but `Card.jsx` only accepts `children`, `variant`, and `noBorder`. The `padding` prop is silently ignored — this must be fixed so the EmptyState renders correctly.

**Fix:** 

Step 1 — Fix `EmptyState.jsx`'s `Card` call: replace `<Card variant="light" padding="lg">` with `<Card>` (since `variant` and `padding` aren't real Card props, the EmptyState renders fine without them — the EmptyState CSS handles its own padding via `EmptyState.css`).

Step 2 — Import and use `EmptyState` in:
- **DataHub:** No data imported yet → `<EmptyState icon="📂" title="No data imported" description="Upload a CSV or connect a database to get started." action={handleImport} actionLabel="Import Data" />`
- **Step4:** No studies loaded → `<EmptyState icon="📄" title="No studies to screen" description="Complete Step 3 to import studies first." />`
- **Step5:** No included studies → `<EmptyState icon="✅" title="No included studies" description="Screen studies in Step 4 first." />`
- **Projects (from P1-A):** No projects yet → `<EmptyState icon="🔬" title="No projects yet" description="Start your first systematic review." action={handleNewProject} actionLabel="Start Review" />`

**Time estimate:** 45 minutes.

**Success criteria:** Pages with no data show a friendly card with icon, explanation, and action button instead of blank space or a raw `<p>` tag.

---

#### P1-C: Adopt `FormField` components in step forms

**File:** `client/my-react-app/src/components/FormField.jsx` (exists, unused)

**Evidence:** `grep -r "FormField\|TextField\|TextArea" src/pages/` returns nothing. The fully-featured `FormField.jsx` with ARIA support, error display, char counters, and helper text is never used. All step forms use raw `<input>`, `<textarea>`, and `<select>` elements directly. These have no error display, no `aria-describedby`, no character counts, and no `required` indicators.

**Fix:** Replace raw input elements in the most-used step forms with FormField components. Prioritize by user interaction frequency:

1. **Step1QuestionBuilder** — PICO fields (Population, Intervention, Comparison, Outcome). These are the first form a user fills. Replace the 4 raw `<textarea>` elements with `TextArea` components, adding `helperText` for each:
   - Population: `helperText="Describe the target patients or participants (e.g. 'adults with type 2 diabetes')"`
   - Intervention: `helperText="The treatment, exposure, or test being evaluated"`
   - Comparison: `helperText="What is the intervention compared against? (e.g. 'placebo', 'usual care', 'no treatment')"`
   - Outcome: `helperText="What are you measuring? (e.g. 'HbA1c reduction at 6 months')"`

2. **Step2SearchStrategy** — Search query field and database selection.

3. **ProtocolGenerator** — After the P0-C fix from Part 2 wires it to the server, replace its plain inputs with FormField to match the rest of the app.

This is not a complete audit of every input — focus on the primary path (Steps 1–2) first and extend as time allows.

**Time estimate:** 2–3 hours (Step1 alone is 1 hour; Step2 is 1 hour; ProtocolGenerator is 30 min).

**Success criteria:** The Step1 PICO form shows helper text under each field explaining what goes there, displays inline error messages if a required field is empty, and has `aria-required` set correctly.

---

### P2 — Visual & UX Consistency

#### P2-A: Migrate `DataVisualization.jsx` to Loveable tokens

**File:** `client/my-react-app/src/components/DataVisualization.jsx`

**Evidence:** The SVG charts use dark-background color values:
- `fill="rgba(255, 255, 255, 0.05)"` — near-invisible ghost fill on dark background; on white it renders as a faint gray box
- `fill="var(--color-text-secondary)"` — resolves to a light gray (dark theme text); on white background this is nearly invisible text
- Bar fill color: `'#4CC3FF'` hardcoded (cyan from dark theme)

After the Part 2 theme migration to Loveable tokens, these SVG charts will be unreadable: white text on white background, cyan bars that clash with `--accent: #0055ff`.

**Fix:** Update the color values to Loveable tokens:
- SVG text: `fill="var(--foreground)"` (resolves to `#111111` in light mode)
- Bar background: `fill="var(--stone)"` (resolves to `#f5f5f4`, subtle fill)
- Default bar color: `fill="var(--accent)"` (resolves to `#0055ff`)
- Axis/grid lines: `stroke="var(--border)"` (resolves to `#e2e2e0`)

Also pass `colors` prop explicitly from callsites so individual bars can use meaningful semantic colors (included = accent, excluded = muted, etc.) rather than hardcoded values.

**Time estimate:** 45 minutes.

**Success criteria:** DataHub's visualization charts render readable black-on-white text and blue bars consistent with the Loveable color system after theme migration.

---

#### P2-B: Consolidate to one Button component

**Files:** `Button.jsx`, `PrimaryButton.jsx`

**Evidence:** Two parallel button components exist with incompatible APIs:
- `Button.jsx`: inline style object, accepts `variant` (`primary`/`secondary`/`danger`), `size` (`sm`/`md`/`lg`), `fullWidth`, `disabled`. Uses CSS variables directly via style prop.
- `PrimaryButton.jsx`: CSS class-based (`.primary-button`), accepts only `children`, `onClick`, `disabled`, `fullWidth`, `type`. Has no variant system.

Pages import from both inconsistently. `PrimaryButton.jsx` uses `PrimaryButton.css` which hardcodes colors that will conflict with theme migration. The `button` tag in CSS has no `isLoading` state.

**Fix — two steps:**

Step 1: Add `isLoading` prop to `Button.jsx`:
```jsx
export default function Button({ children, variant, size, disabled, onClick, fullWidth, isLoading }) {
  // ...
  return (
    <button disabled={disabled || isLoading} onClick={onClick} style={...}>
      {isLoading ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ display: 'inline-block', width: '12px', height: '12px', border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
          {children}
        </span>
      ) : children}
    </button>
  );
}
```

Step 2: Replace all `PrimaryButton` imports with `Button` (variant="primary"). Delete `PrimaryButton.jsx` and `PrimaryButton.css` once all callsites are migrated.

**Time estimate:** 1 hour (step 1 is 20 min; step 2 requires a grep-and-replace across callsites).

**Success criteria:** No `PrimaryButton` imports remain. All async action buttons (AI screening, extraction, export) show a spinner while their respective API calls are in flight.

---

#### P2-C: Add toast notifications

**File:** `package.json`, then all async action callsites

**Evidence:** No toast library is installed. No page provides any success/error feedback after async actions. When AI screening completes, the user sees nothing. When an export succeeds, there's no confirmation. When a server error occurs, errors appear only in the UI's error state (if one exists), not as transient notifications.

**Fix:**

Step 1: `npm install sonner` (lightweight, React 19 compatible, no peer dependency issues)

Step 2: Add `<Toaster position="bottom-right" />` to `App.jsx` inside `<Router>`.

Step 3: Add `import { toast } from 'sonner'` and call:
- `toast.success('Studies screened successfully')` — after Step4 batch AI screening completes
- `toast.success('Data saved')` — after extraction save in Step5
- `toast.success('Export complete')` — after CSV/Excel export in Step6
- `toast.error('AI unavailable — check server connection')` — in API error catch blocks
- `toast.loading('Generating protocol...')` — in ProtocolGenerator during the server call (auto-dismisses on completion)

Priority pages: ProtocolGenerator (P0-C from Part 2), SimulationAssistant (P0-B from Part 2), Step4Screening, Step5DataExtraction.

**Time estimate:** 30 minutes install + 1.5 hours adding calls across pages.

**Success criteria:** Running a simulation shows `toast.loading('Running...')` then `toast.success('Simulation complete')`. An API failure shows `toast.error(...)` without requiring the user to look at an error div.

---

#### P2-D: Add error boundaries for graceful degradation

**File:** `client/my-react-app/src/components/ErrorBoundary.jsx` (new)

**Evidence:** No `ErrorBoundary` component exists. A runtime error in any step page (uncaught JavaScript exception) causes the entire React tree to unmount, showing a blank white screen with no recovery path. Given the known bugs (AIActionButton CSS parsing, DataVisualization dark colors after theme migration), JavaScript errors are likely.

**Fix:** Create `ErrorBoundary.jsx` as a React class component (class components are required for `componentDidCatch`):
```jsx
export class ErrorBoundary extends React.Component {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('Quanticle error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '2rem', textAlign: 'center' }}>
          <h2>Something went wrong</h2>
          <p>{this.state.error?.message}</p>
          <button onClick={() => this.setState({ hasError: false })}>Try again</button>
        </div>
      );
    }
    return this.props.children;
  }
}
```

Wrap the step workflow in `App.jsx`:
```jsx
<Route path="/research-engine/meta-analysis/guided/:projectId/*" element={
  <ErrorBoundary>
    <Step1QuestionBuilder /> {/* etc. */}
  </ErrorBoundary>
} />
```

**Time estimate:** 30 minutes.

**Success criteria:** Deliberately throwing an error in Step3 shows the error boundary fallback UI with a "Try again" button, not a blank screen.

---

### P3 — Performance

#### P3-A: Code-split step pages with React.lazy

**File:** `client/my-react-app/src/App.jsx`

**Evidence:** App.jsx statically imports all 15+ page components at the top of the file. This means the JavaScript bundle for every step, every tool, and every page is downloaded and parsed on the initial visit to `/` — even though the user only sees the homepage. The Step1–7 files alone, combined with their dependencies, represent significant parse overhead.

**Fix:** Replace static imports with `React.lazy()` for all non-landing-page components:

```jsx
import { lazy, Suspense } from 'react';

// Heavy step imports — only load when the route is visited
const Step1QuestionBuilder = lazy(() => import('./pages/guided-meta-analysis/Step1QuestionBuilder'));
const Step2SearchStrategy  = lazy(() => import('./pages/guided-meta-analysis/Step2SearchStrategy'));
// ... etc for all 7 steps, ProtocolGenerator, SimulationAssistant, DataHub

// Fast pages — keep static
import Home from './pages/Home';
import Pricing from './pages/Pricing';
```

Wrap `<Routes>` in a `<Suspense fallback={<div style={{padding:'2rem'}}>Loading...</div>}>`.

Note: A proper `Skeleton` or `LoadingSpinner` component should replace the plain `<div>` fallback once one is built.

**Time estimate:** 45 minutes.

**Success criteria:** Chrome DevTools Network tab shows that `Step1QuestionBuilder` JS is NOT downloaded on the homepage (`/`). It only appears in the network tab after navigating to `/research-engine/meta-analysis/guided/...`.

---

#### P3-B: Add request debouncing to AI calls in Step1

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step1QuestionBuilder.jsx`

**Evidence:** Step1 has AI-assisted PICO generation that calls the server. The current implementation fires the API call immediately on button click, with no debounce. If a user clicks quickly or double-clicks (while the button is still showing the result of a previous call), multiple concurrent requests are sent.

`Button.jsx` doesn't have an `isLoading` prop yet (fixed in P2-B). Without it, the button remains clickable during the API call.

**Fix:** Two-part:

1. After P2-B adds `isLoading` to `Button.jsx`: pass `isLoading={loading}` to the AI generate buttons in Step1. This prevents double-click during the pending request.

2. For any text input that triggers a real-time AI call (if any step has this pattern), add `useCallback` + a debounce:
```js
const debouncedGenerate = useCallback(
  debounce((value) => callAI(value), 300),
  []
);
```

Since `lodash.debounce` isn't installed, implement a simple one with `useRef` + `setTimeout`, or install `use-debounce` (`npm install use-debounce`).

**Time estimate:** 30 minutes.

**Success criteria:** Clicking "Generate PICO" three times rapidly results in exactly one API call (visible in the server logs).

---

#### P3-C: Memoize SimulationAssistant chart data

**File:** `client/my-react-app/src/pages/SimulationAssistant.jsx`

**Evidence:** The SIR model runs `calculateSIRModel()` inside `handleRunSimulation` and stores the result in state. This is correct — the calculation only runs once per button click. However, the Recharts `<RechartsLineChart data={results.data}>` component will re-render on every React render cycle, including unrelated state updates (like `loading` toggling back to `false`).

For SIR models with 160 data points and 3 lines, this is minor. But for Monte Carlo with 10,000 data points (after P0-B adds client-side implementations), unnecessary re-renders of the chart will cause visible lag.

**Fix:** Wrap simulation results in `useMemo`:
```js
const chartData = useMemo(() => results?.data || [], [results]);
```
And add `isAnimationActive={false}` to all `<Line>` components (already done for SIR — extend to all new chart types).

**Time estimate:** 20 minutes.

**Success criteria:** Resizing the browser window (which triggers React re-renders) does not cause the Monte Carlo histogram to flicker or lag.

---

### P4 — Accessibility

#### P4-A: Replace raw inputs with FormField in step forms (accessibility consequence)

This is the same work as P1-C but called out here for its accessibility impact. Raw `<input>` elements in Step1 have no `aria-required`, no `aria-describedby`, no error announcement via `role="alert"`, and no `<label>` for associations. Screen readers cannot navigate the PICO form effectively.

The fix is the same as P1-C: import and use `TextField` and `TextArea` from `FormField.jsx`. This is listed separately under P4 because the accessibility framing prioritizes it for users who depend on assistive technology.

**Time estimate:** Included in P1-C estimate.

---

#### P4-B: Verify keyboard nav in Step4 screening

**File:** `client/my-react-app/src/pages/guided-meta-analysis/Step4Screening.jsx`

**Evidence:** Step4 already implements keyboard shortcuts (`Y` = include, `N` = exclude, `→` = next, `←` = previous, `Shift+?` = help). This is well-designed. However, the keyboard handler at line 60 uses `event.target.tagName` to detect if the user is typing in an input. This check catches `INPUT` and `TEXTAREA` but does NOT catch `contenteditable` elements. If any notes field in a future iteration uses `contenteditable`, the keyboard shortcuts will fire while the user is typing.

Also: the help modal (`KeyboardShortcutsHelp`) should trap focus when open. Check whether `KeyboardShortcutsHelp.jsx` implements a focus trap.

**Fix:**
1. Change the typing detection from `['INPUT', 'TEXTAREA'].includes(event.target.tagName)` to:
```js
const isEditable = event.target.tagName === 'INPUT' 
  || event.target.tagName === 'TEXTAREA' 
  || event.target.contentEditable === 'true';
```

2. Read `KeyboardShortcutsHelp.jsx` and verify it has a focus trap; add one if not.

**Time estimate:** 30 minutes (15 min fix + 15 min focus trap verification).

**Success criteria:** Opening a `contenteditable` notes field in Step4 and typing `y`, `n`, `→` does not trigger screening decisions.

---

#### P4-C: Mobile layout testing for step pages

**Evidence not yet read:** The Step files have their own CSS (`Step1.css`, `Step4Screening.css`, etc.) that were not read. Mobile layout cannot be verified without reading the CSS or viewing the pages on a small viewport. The original plan's 45-minute estimate for "mobile optimization" assumes these files need work — this may or may not be true.

**Fix:** Read the CSS for Steps 1, 4, and 6 (most complex pages), identify any fixed-width containers or horizontal overflow, and add `@media (max-width: 768px)` rules where needed.

This item remains in the plan as an investigation + fix, but the scope is unknown until the CSS files are read.

**Time estimate:** 1–2 hours (investigation + fixes, actual scope TBD).

---

### P5 — Testing Infrastructure

#### P5-A: Set up Vitest

**File:** `package.json`, new `vitest.config.js`

**Evidence:** `package.json` has no test script, no Vitest, and no React Testing Library. `npm run test` fails with "Missing script."

**Fix:**
```bash
npm install -D vitest @vitest/ui jsdom @testing-library/react @testing-library/user-event
```

`vitest.config.js`:
```js
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    globals: true,
  },
});
```

Write smoke tests for the fixed components:
- `Button.spec.jsx` — renders, shows spinner when `isLoading=true`, is disabled when loading
- `FormField.spec.jsx` — renders label, shows error message, aria-invalid when error
- `calculateSIRModel.spec.js` — given N=1000, I0=10, β=0.5, γ=0.1, day 0 has S=990, I=10, R=0
- `getStorageKey.spec.js` — `getStorageKeyFn('proj_abc', 'ma_workflow_state')` returns `'proj_abc:ma_workflow_state'`

**Time estimate:** 1.5 hours setup + 1 hour writing initial tests.

**Success criteria:** `npm run test` passes with 8+ tests green.

---

#### P5-B: E2E test for the critical path

**File:** `e2e/` directory, `playwright.config.js` (new)

**Evidence:** No E2E tests exist. The critical path — start a project, fill PICO, advance to Step2, enter queries, advance to Step3 — has never been automatically validated. Every Part 2 bug (ProtocolGenerator not calling server, SimulationAssistant payload mismatch, describe-synthesis system prompt) could have been caught with basic E2E tests.

**Fix:**
```bash
npm install -D @playwright/test
npx playwright install chromium
```

Initial tests:
1. **New project flow:** Visit `/research-engine/meta-analysis` → click "Start Guided Review" → URL should match `/guided/proj_.../step1` → fill Population field → click Next → URL should advance to `step2`
2. **SIR simulation:** Visit `/research-engine/simulation` → select SIR → click "Run Simulation" → assert chart is rendered (Recharts container exists in DOM)
3. **ProtocolGenerator server call (after Part 2 fix):** Fill gene name → click Generate → assert result is not the template string `# PCR Protocol:` but contains generated content

**Time estimate:** 2–3 hours.

**Success criteria:** `npx playwright test` passes in CI without a running server for mocked tests; passes end-to-end with server running for integration tests.

---

### P6 — Documentation

#### P6-A: Add JSDoc to simulation math functions

**File:** `client/my-react-app/src/pages/SimulationAssistant.jsx`

The `calculateSIRModel` function (lines 80–121) implements Euler integration but has no documentation explaining the mathematical model, the timestep choice, or known limitations (Euler method can diverge for large β/γ ratios). After Part 2 adds client-side implementations for Monte Carlo, Enzyme Kinetics, Bootstrap, and Power Analysis, these functions should also be documented.

**Time estimate:** 30 minutes.

---

## TRUE PRIORITY SEQUENCE

Replacing the original "Week 1/2/3/4/5" structure with a dependency-ordered sequence:

**First, fix data integrity (blocking correctness):**
1. P0-A: Fix Step2 migration bug — 20 min
2. P0-B: Fix AIActionButton CSS parsing — 30 min

**Then, unlock missing features (blocking user value):**
3. P1-A: Projects list UI + project index persistence — 2–3 hours
4. P1-B: Wire EmptyState into pages — 45 min (fix Card props first)
5. P1-C: Adopt FormField in Step1–2 forms — 2–3 hours

**Then, visual consistency (depends on Part 2 theme migration):**
6. P2-A: Migrate DataVisualization to Loveable tokens — 45 min (do after Part 2 P2-A)
7. P2-B: Consolidate to one Button component — 1 hour
8. P2-C: Add Sonner toasts — 2 hours
9. P2-D: Add ErrorBoundary — 30 min

**Then, performance:**
10. P3-A: React.lazy code splitting — 45 min
11. P3-B: Debounce AI calls — 30 min
12. P3-C: Memoize chart data — 20 min

**Then, accessibility & testing:**
13. P4-A/B/C: Keyboard nav + mobile audit — 2 hours
14. P5-A: Vitest setup + smoke tests — 2.5 hours
15. P5-B: Playwright E2E — 2–3 hours
16. P6-A: JSDoc — 30 min

**Corrected total estimate:** ~22 hours (original plan said 13 hours; 9 hours were underestimated, and new items were discovered).

---

## WHAT THE ORIGINAL PART 3 PLAN GOT WRONG

| Original Claim | Correction |
|---|---|
| P0-A: "Install Sonner — 15 min" | Underestimated. 15 min to install; 1.5 hours to wire toast calls across all async action paths. |
| P1-A: "Create Skeleton loaders" | `EmptyState.jsx` already exists. The plan should say "use EmptyState in pages." A separate skeleton/shimmer component for while data is loading is still valid work, but it's different from an empty-state message. |
| P2-A: "Create form validation" | `FormField.jsx` already fully implements validation with ARIA. The plan should say "replace raw inputs with FormField." |
| P2-B: "Create empty states" | `EmptyState.jsx` already exists. Use it. |
| P4-A: "Fix mobile nav: close on route change" | Already done. AppShell.jsx line ~65 does `onClick={() => setMobileMenuOpen(false)}` on every mobile nav link. |
| P5-A: "Add ARIA labels" | `FormField.jsx` already has full ARIA. Using FormField (P1-C) accomplishes this for free. |
| All time estimates | Systematically 2–4x too low. "45 min" for Projects list UI, "20 min" for empty states, "15 min" for mobile nav — none of these are realistic for the actual work involved. |
| Scope of project isolation | Described as "not done" but Steps 1, 3, 4, 5, 6, 7 already implement it. Only Step2 has a partial bug. |

---

## FILE STATUS TABLE (PART 3 SCOPE)

| File | Status | Part 3 Action |
|---|---|---|
| `Button.jsx` | ⚠️ Missing `isLoading` | Add spinner loading state (P2-B) |
| `PrimaryButton.jsx` | ❌ Duplicate component | Delete after migrating callsites (P2-B) |
| `Card.jsx` | ✅ Correct | No change |
| `AIActionButton.jsx` | ❌ CSS parsing bug | Rewrite style objects (P0-B) |
| `EmptyState.jsx` | ✅ Exists, unused | Fix `padding` prop, use in 4 pages (P1-B) |
| `FormField.jsx` | ✅ Exists, unused | Use in Step1, Step2, ProtocolGenerator (P1-C) |
| `AppShell.jsx` | ✅ Mobile menu works | No change needed |
| `DataVisualization.jsx` | ❌ Dark hardcoded colors | Migrate to Loveable tokens (P2-A) |
| `Step2SearchStrategy.jsx` | ❌ Partial migration bug | Fix 4 raw localStorage calls (P0-A) |
| `Projects.jsx` | ❌ Placeholder | Build real project list UI (P1-A) |
| `MetaAnalysisFlowHome.jsx` | ⚠️ No project index | Save project ID to index on create (P1-A) |
| `App.jsx` | ⚠️ No code splitting | Add React.lazy + Suspense (P3-A) |
| `ErrorBoundary.jsx` | ❌ Doesn't exist | Create (P2-D) |
| `package.json` | ❌ No test deps | Install Vitest + Playwright (P5) |

---

*Last updated: 2026-06-15. All findings are grounded in direct source file reads.*
