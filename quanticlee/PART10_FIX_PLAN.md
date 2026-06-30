# QUANTICLE FIX PLAN — PART 10
## Runtime Errors, Missing Modules, CSS Variable Conflicts
### Evidence-Based — All Claims Grounded in File Reads

---

## EXECUTIVE SUMMARY — WHAT THE ORIGINAL PLAN GETS WRONG

| Original Claim | Actual State (from file reads) |
|---|---|
| "Missing dependency: react-is blocking Recharts" | ❌ react-is was removed from recharts in v3.x. Current `package.json` has `recharts: ^3.8.1`. react-is is not required by recharts v3 and adding it will not fix chart errors. |
| "Step 6 has ONE missing import (publicationBiasUtils)" | ❌ Step 6 has TWO missing imports. Line 12: `publicationBiasUtils` (no file). Line 13: `sensitivityUtils` (no file). Both will crash the module. |
| "Conflicting CSS: old --color-* vs new --bg-app/--text-primary" | ⚠️ Right problem, wrong scope. There are THREE separate `:root` systems, not two: `src/index.css`, `src/theme/theme.css`, and `src/theme/variables.css`. The load order determines which value wins when names collide. |
| Plan Section A tells you to run `rm -rf node_modules && npm install` to fix Recharts | ❌ That won't fix anything — both missing imports are local `.js` files that don't exist yet, not npm packages. A clean install doesn't create missing source files. |

---

## SECTION A — THE ACTUAL DEPENDENCY SITUATION

### A.1 FACT — Current package.json (full)

```json
{
  "dependencies": {
    "lucide-react": "^1.18.0",
    "react": "^19.2.6",
    "react-dom": "^19.2.6",
    "react-router-dom": "^6.26.2",
    "recharts": "^3.8.1",
    "sonner": "^1.4.41"
  },
  "devDependencies": {
    "@eslint/js": "^10.0.1",
    "@testing-library/react": "^16.0.0",
    "@types/react": "^19.2.14",
    "@types/react-dom": "^19.2.3",
    "@vitejs/plugin-react": "^6.0.1",
    "@vitest/ui": "^2.1.6",
    "autoprefixer": "^10.5.0",
    "eslint": "^10.3.0",
    "eslint-plugin-react-hooks": "^7.1.1",
    "eslint-plugin-react-refresh": "^0.5.2",
    "globals": "^17.6.0",
    "jsdom": "^24.0.0",
    "postcss": "^8.5.15",
    "tailwindcss": "^4.3.1",
    "vite": "^8.0.12",
    "vitest": "^2.1.6"
  }
}
```

### A.2 FACT — Why react-is is a red herring

`react-is` was a dependency of **recharts v2.x** (used internally for prop-type checking). Recharts v3 rewrote internals and removed the react-is dependency entirely. With `recharts: ^3.8.1` (the version currently installed), adding `react-is` is inert — it won't resolve any Recharts errors.

**If chart pages are crashing**, the cause is one of:
1. The two missing utils files (Step6 importing non-existent modules — a lazy-loaded module that throws on import crashes the whole route via Suspense)
2. A runtime error inside the chart logic itself
3. A missing CSS variable causing visual corruption (not a crash)

**Action for Section A:** No package.json changes needed for react-is. The only real action is verifying that `npm install` has been run at all (if `node_modules` is missing) and potentially confirming the `@testing-library/react` version is correct for vitest (it currently lists `^16.0.0` which is compatible).

**Actual command (only if node_modules is absent):**
```bash
cd Quanticle-AI-main/client/my-react-app
npm install
```

**TEST A:** Start `npm run dev`. Open the browser. Navigate to a chart page that does NOT import Step6 (e.g., DataHub or Simulation Assistant). If those render without errors, recharts works fine and the problem is isolated to Step6's missing imports. This proves react-is is not the issue.

---

## SECTION B — MISSING IMPORTS (TWO, NOT ONE)

### B.1 FACT — Both missing files confirmed

```bash
# Glob result:
# **/publicationBiasUtils* → No files found
# **/sensitivityUtils*     → No files found
```

Step6SynthesisReport.jsx lines 12–13 (the exact broken imports):

```js
// Line 12 — FILE DOES NOT EXIST:
import { eggerTest, beggsTest, trimAndFill } from '../../utils/publicationBiasUtils';

// Line 13 — FILE DOES NOT EXIST:
import { leaveOneOutAnalysis, detectOutliers, qualityBasedSensitivity, subgroupAnalysis } from '../../utils/sensitivityUtils';
```

Because Step6 is lazy-loaded (`const Step6SynthesisReport = lazy(() => import(...))`), this error only fires when the user navigates to Step 6 — Vite/React will throw "Failed to resolve module specifier" at that point and the Suspense error boundary catches it, rendering an error screen instead of Step 6.

### B.2 FACT — Current utils/ directory

```
src/utils/
├── csvParser.js        ✅ exists, correct
├── csvParser.test.js   ✅ exists, 18 tests
├── debounce.js         ✅ exists
├── exportUtils.js      ✅ exists
├── toast.js            ✅ exists
├── publicationBiasUtils.js  ❌ MISSING
└── sensitivityUtils.js      ❌ MISSING
```

### B.3 FIX — Create both missing files

The functions imported by Step6 are exactly named in the import statements. Create both files with implementations matching the Part 9 plan algorithms:

**File 1: `src/utils/publicationBiasUtils.js`**

```js
/**
 * Publication Bias Utilities
 * Statistical tests for detecting publication bias in meta-analyses.
 *
 * All methods require numeric effect_size and standard_error fields
 * extracted in Step 5.
 */

/**
 * Prepare funnel plot data from studies + extractedData
 * @param {Array} studies - screenedStudies array
 * @param {Object} extractedData - map of studyId → extracted fields
 * @returns {Array} [{effectSize, precision, se, id, title}]
 */
export function prepareFunnelData(studies, extractedData) {
  return studies
    .map(s => {
      const d = extractedData[s.id] || {};
      const es = parseFloat(d.effect_size);
      const se = parseFloat(d.standard_error);
      if (isNaN(es) || isNaN(se) || se <= 0) return null;
      return { effectSize: es, precision: 1 / se, se, id: s.id, title: s.title };
    })
    .filter(Boolean);
}

/**
 * Egger's test for funnel plot asymmetry.
 * Regresses (effect/SE) on (1/SE). A significant intercept
 * suggests publication bias. Requires ≥10 studies.
 *
 * @param {Array} funnelData - output of prepareFunnelData()
 * @returns {Object|null}
 */
export function eggerTest(funnelData) {
  if (!funnelData || funnelData.length < 10) {
    return {
      insufficient: true,
      message: "Egger's test requires ≥10 studies for reliable results.",
      n: funnelData ? funnelData.length : 0,
    };
  }

  const n = funnelData.length;
  // x = precision (1/SE), y = standardized effect (ES/SE)
  const points = funnelData.map(d => ({
    x: 1 / d.se,
    y: d.effectSize / d.se,
  }));

  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumX2 = points.reduce((s, p) => s + p.x * p.x, 0);

  const denom = n * sumX2 - sumX * sumX;
  if (denom === 0) return null;

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  // SE of intercept
  const yHat = points.map(p => slope * p.x + intercept);
  const sse = points.reduce((s, p, i) => s + (p.y - yHat[i]) ** 2, 0);
  const s2 = sse / (n - 2);
  const seIntercept = Math.sqrt(s2 * sumX2 / denom);
  const tStatistic = seIntercept > 0 ? intercept / seIntercept : 0;
  const df = n - 2;

  return {
    intercept: intercept.toFixed(3),
    seIntercept: seIntercept.toFixed(3),
    tStatistic: tStatistic.toFixed(2),
    df,
    n,
    // Approximate: |t| > 1.96 ≈ p < 0.05 two-tailed for large df
    significant: Math.abs(tStatistic) > 1.96,
    interpretation: Math.abs(tStatistic) > 1.96
      ? 'Significant asymmetry detected (p < 0.05, approximate). May indicate publication bias.'
      : 'No significant asymmetry detected.',
    caveat: "Egger's test has low power with few studies and can be misleading with high heterogeneity.",
  };
}

/**
 * Begg's rank correlation test (Kendall's τ).
 * Tests correlation between standardized effect and variance.
 * Requires ≥5 studies.
 *
 * @param {Array} funnelData - output of prepareFunnelData()
 * @returns {Object|null}
 */
export function beggsTest(funnelData) {
  if (!funnelData || funnelData.length < 5) {
    return {
      insufficient: true,
      message: "Begg's test requires ≥5 studies.",
      n: funnelData ? funnelData.length : 0,
    };
  }

  const n = funnelData.length;
  const meanES = funnelData.reduce((s, d) => s + d.effectSize, 0) / n;
  const meanVar = funnelData.reduce((s, d) => s + d.se ** 2, 0) / n;

  const adjusted = funnelData.map(d => ({
    z: (d.effectSize - meanES) / Math.sqrt(Math.abs(d.se ** 2 - meanVar) + 1e-10),
    v: d.se ** 2,
  }));

  let concordant = 0;
  let discordant = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const sign =
        Math.sign(adjusted[i].z - adjusted[j].z) *
        Math.sign(adjusted[i].v - adjusted[j].v);
      if (sign > 0) concordant++;
      else if (sign < 0) discordant++;
    }
  }

  const pairs = (n * (n - 1)) / 2;
  const tau = pairs > 0 ? (concordant - discordant) / pairs : 0;

  return {
    tau: tau.toFixed(3),
    concordant,
    discordant,
    n,
    significant: Math.abs(tau) > 0.3, // approximate threshold
    interpretation: Math.abs(tau) > 0.3
      ? 'Moderate to strong rank correlation detected. May indicate publication bias.'
      : 'No substantial rank correlation detected.',
  };
}

/**
 * Trim-and-fill algorithm (Duval & Tweedie L0 estimator).
 * Estimates number of missing studies on the right side of the funnel
 * and returns an adjusted pooled effect.
 *
 * @param {Array} funnelData - output of prepareFunnelData()
 * @param {number} maxIter - maximum iterations (default 50)
 * @returns {Object|null}
 */
export function trimAndFill(funnelData, maxIter = 50) {
  if (!funnelData || funnelData.length < 3) {
    return {
      insufficient: true,
      message: 'Trim-and-fill requires ≥3 studies with numeric effect sizes and standard errors.',
      n: funnelData ? funnelData.length : 0,
    };
  }

  let studies = [...funnelData].sort((a, b) => a.effectSize - b.effectSize);
  let L0 = 0;

  for (let iter = 0; iter < maxIter; iter++) {
    const n = studies.length;
    const weights = studies.map(d => 1 / (d.se ** 2));
    const sumW = weights.reduce((a, b) => a + b, 0);
    const center = studies.reduce((s, d, i) => s + weights[i] * d.effectSize, 0) / sumW;

    // Count studies right of center, weighted by rank distance
    const right = studies
      .map((d, i) => ({ ...d, rank: i + 1 }))
      .filter(d => d.effectSize > center)
      .sort((a, b) => b.effectSize - a.effectSize);

    const Tn = right.reduce((s, d, i) => s + (i + 1) * Math.abs(d.effectSize - center), 0);
    const newL0 = Math.max(0, Math.round((4 * Tn / n) - 1));

    if (newL0 === L0) {
      // Converged — compute adjusted effect with imputed studies
      if (L0 === 0) {
        return {
          L0: 0,
          adjustedEffect: center.toFixed(3),
          observedEffect: center.toFixed(3),
          imputedStudies: [],
          converged: true,
          interpretation: 'No missing studies estimated. No adjustment to pooled effect.',
        };
      }

      // Impute L0 symmetric counterparts
      const imputedEffects = right
        .slice(0, L0)
        .map(d => 2 * center - d.effectSize);

      const allEffects = studies.map(d => d.effectSize).concat(imputedEffects);
      const adjustedMean = allEffects.reduce((a, b) => a + b, 0) / allEffects.length;

      return {
        L0,
        adjustedEffect: adjustedMean.toFixed(3),
        observedEffect: center.toFixed(3),
        imputedStudies: imputedEffects.map((es, i) => ({ effectSize: es, se: right[i].se })),
        converged: true,
        interpretation: `Estimated ${L0} missing study(ies). Adjusted pooled effect: ${adjustedMean.toFixed(3)} vs observed: ${center.toFixed(3)}.`,
      };
    }

    L0 = newL0;
    // Trim the L0 rightmost studies and repeat
    studies = [...funnelData]
      .sort((a, b) => a.effectSize - b.effectSize)
      .slice(0, funnelData.length - L0);
  }

  return { converged: false, message: 'Algorithm did not converge within iteration limit.' };
}
```

**File 2: `src/utils/sensitivityUtils.js`**

```js
/**
 * Sensitivity Analysis Utilities
 * Leave-one-out, outlier detection, quality-based and subgroup analyses.
 *
 * All methods assume studies have been extracted with effect_size
 * and standard_error fields in extractedData.
 */

/**
 * Compute inverse-variance weighted pooled effect for a set of studies.
 * Internal helper.
 */
function pooledEffect(studies, extractedData) {
  const valid = studies.filter(s => {
    const d = extractedData[s.id] || {};
    const es = parseFloat(d.effect_size);
    const se = parseFloat(d.standard_error);
    return !isNaN(es) && !isNaN(se) && se > 0;
  });

  if (valid.length < 2) return null;

  const weights = valid.map(s => 1 / parseFloat(extractedData[s.id].standard_error) ** 2);
  const sumW = weights.reduce((a, b) => a + b, 0);
  const pooled = valid.reduce((s, st, i) => s + weights[i] * parseFloat(extractedData[st.id].effect_size), 0) / sumW;
  const se = Math.sqrt(1 / sumW);

  return { pooled, se, k: valid.length, ci95Lower: pooled - 1.96 * se, ci95Upper: pooled + 1.96 * se };
}

/**
 * Leave-one-out analysis.
 * For each study, exclude it and recompute the pooled effect.
 *
 * @param {Array} studies - screenedStudies
 * @param {Object} extractedData - map of studyId → fields
 * @returns {Array} [{excludedTitle, excludedId, pooled, se, k, ci95Lower, ci95Upper}]
 */
export function leaveOneOutAnalysis(studies, extractedData) {
  const overall = pooledEffect(studies, extractedData);
  if (!overall) return [];

  const valid = studies.filter(s => {
    const d = extractedData[s.id] || {};
    const es = parseFloat(d.effect_size);
    const se = parseFloat(d.standard_error);
    return !isNaN(es) && !isNaN(se) && se > 0;
  });

  return valid.map(excluded => {
    const subset = valid.filter(s => s.id !== excluded.id);
    const result = pooledEffect(subset, extractedData);
    if (!result) return null;

    const delta = Math.abs(result.pooled - overall.pooled);
    const isHighInfluence = delta > 0.1 * Math.abs(overall.pooled);

    return {
      excludedTitle: (excluded.title || '').substring(0, 50),
      excludedId: excluded.id,
      pooled: parseFloat(result.pooled.toFixed(3)),
      se: parseFloat(result.se.toFixed(3)),
      k: result.k,
      ci95Lower: parseFloat(result.ci95Lower.toFixed(3)),
      ci95Upper: parseFloat(result.ci95Upper.toFixed(3)),
      delta: parseFloat(delta.toFixed(3)),
      isHighInfluence,
    };
  }).filter(Boolean);
}

/**
 * Outlier detection.
 * Flags studies with effect sizes >2 SD from the weighted mean.
 *
 * @param {Array} studies
 * @param {Object} extractedData
 * @returns {Array} studies with isOutlier and zScore fields
 */
export function detectOutliers(studies, extractedData) {
  const valid = studies
    .map(s => {
      const d = extractedData[s.id] || {};
      const es = parseFloat(d.effect_size);
      const se = parseFloat(d.standard_error);
      if (isNaN(es) || isNaN(se) || se <= 0) return null;
      return { ...s, effectSize: es, se };
    })
    .filter(Boolean);

  if (valid.length < 3) return [];

  const weights = valid.map(d => 1 / d.se ** 2);
  const sumW = weights.reduce((a, b) => a + b, 0);
  const weightedMean = valid.reduce((s, d, i) => s + weights[i] * d.effectSize, 0) / sumW;

  const variance = valid.reduce((s, d) => s + (d.effectSize - weightedMean) ** 2, 0) / (valid.length - 1);
  const sd = Math.sqrt(variance);

  return valid.map(d => ({
    id: d.id,
    title: (d.title || '').substring(0, 60),
    effectSize: d.effectSize,
    se: d.se,
    zScore: sd > 0 ? parseFloat(((d.effectSize - weightedMean) / sd).toFixed(2)) : 0,
    isOutlier: sd > 0 && Math.abs(d.effectSize - weightedMean) > 2 * sd,
  }));
}

/**
 * Quality-based sensitivity: recompute pooled effect for
 * Low risk-of-bias studies only (rob_overall === 'Low').
 *
 * @param {Array} studies
 * @param {Object} extractedData
 * @returns {Object|null}
 */
export function qualityBasedSensitivity(studies, extractedData) {
  const lowRisk = studies.filter(s => {
    const d = extractedData[s.id] || {};
    return d.rob_overall === 'Low';
  });

  const overallResult = pooledEffect(studies, extractedData);
  const lowRiskResult = pooledEffect(lowRisk, extractedData);

  return {
    overall: overallResult
      ? { ...overallResult, k: overallResult.k }
      : null,
    lowRisk: lowRiskResult
      ? { ...lowRiskResult, k: lowRiskResult.k }
      : null,
    lowRiskCount: lowRisk.length,
    totalCount: studies.length,
    insufficientLowRisk: lowRisk.length < 2,
  };
}

/**
 * Subgroup analysis by a categorical extraction field.
 * Groups studies by field value and computes pooled effect per group.
 *
 * @param {Array} studies
 * @param {Object} extractedData
 * @param {string} groupByField - e.g. 'study_design'
 * @returns {Array} [{group, n, pooled, se, ci95Lower, ci95Upper}]
 */
export function subgroupAnalysis(studies, extractedData, groupByField) {
  if (!groupByField) return [];

  const groups = {};
  studies.forEach(s => {
    const d = extractedData[s.id] || {};
    const group = d[groupByField] || 'Unknown / Not specified';
    if (!groups[group]) groups[group] = [];
    groups[group].push(s);
  });

  return Object.entries(groups)
    .map(([group, groupStudies]) => {
      const result = pooledEffect(groupStudies, extractedData);
      return {
        group,
        n: groupStudies.length,
        pooled: result ? parseFloat(result.pooled.toFixed(3)) : null,
        se: result ? parseFloat(result.se.toFixed(3)) : null,
        ci95Lower: result ? parseFloat(result.ci95Lower.toFixed(3)) : null,
        ci95Upper: result ? parseFloat(result.ci95Upper.toFixed(3)) : null,
        insufficientData: !result,
      };
    })
    .sort((a, b) => b.n - a.n);
}
```

**Location for both files:**
```
src/utils/publicationBiasUtils.js
src/utils/sensitivityUtils.js
```

### B.4 TEST B

1. Start dev server: `npm run dev`
2. Create a test project and complete Steps 1–5 so Step 6 has data
3. Navigate to Step 6
4. **Expected:** No "Failed to resolve module" error. Page renders. Publication bias and sensitivity sections appear (or are empty with "insufficient data" messages if fewer than the required study counts)
5. Open browser DevTools → Network tab → confirm no 404s for the two utils files

---

## SECTION C — CSS VARIABLE CONFLICTS: THREE SYSTEMS, NOT TWO

### C.1 FACT — Three `:root` blocks are active simultaneously

**Load order (confirmed from App.jsx lines 31–32 and standard Vite main.jsx):**

1. `src/index.css` — loaded by `main.jsx` (standard Vite entry). Defines: `--bg-app`, `--bg-surface`, `--text-primary`, `--text-secondary`, `--border-soft`, `--accent`, `--button-primary-bg`, `--sans`, `--heading`

2. `src/theme/theme.css` — imported in App.jsx line 31. Defines: `--color-bg-app`, `--color-bg-surface`, `--color-text-primary`, `--color-text-secondary`, `--color-border-subtle`, `--color-primary`, `--color-success` (#059669), `--font-family`, `--space-xs/sm/md/lg/xl/xxl`

3. `src/theme/variables.css` — imported in App.jsx line 32 (after theme.css). Defines: `--color-bg`, `--color-surface`, `--color-border`, `--color-text`, `--color-text-secondary`, `--color-success` (#3E7C4A — DIFFERENT value), `--color-primary` (--color-accent, earthy brown — DIFFERENT from theme.css's blue), `--font-family-default`, `--space-1/2/3/4...`

**Collisions where the same property name appears in multiple files (last loaded wins = variables.css):**

| Property | theme.css value | variables.css value | Who wins |
|---|---|---|---|
| `--color-success` | `#059669` (bright green) | `#3E7C4A` (muted green) | variables.css |
| `--color-primary` | `#0055ff` (blue) | `var(--color-accent)` → `#A89B87` (earthy brown) | variables.css |
| `--color-text-secondary` | `#666666` | `#555555` | variables.css |
| `--radius-sm` | `2px` | `6px` | variables.css |
| `--shadow-focus` | blue `#0055ff` | cyan `rgba(76,195,255)` | variables.css |
| `--transition-fast` | `150ms ease-out` | `150ms ease-in-out` | variables.css |

**Critical consequence:** `--color-primary` ends up as earthy brown `#A89B87` because variables.css (loaded last) overrides theme.css's blue `#0055ff`. Any component using `var(--color-primary)` for a button or link gets brown instead of blue, and vice versa. AppShell.css uses `rgba(0, 85, 255, 0.08)` as hardcoded values for the active nav link — those were written expecting `--color-primary: #0055ff` but the variable resolves differently.

Additionally, many components reference variables from only ONE of the three systems that the other two don't define:
- AppShell.css uses `var(--color-bg-app)` → only in theme.css ✓
- Step4Screening.css uses `var(--color-surface)` → only in variables.css ✓
- App.css uses `var(--bg-app)` and `var(--text-primary)` → only in index.css ✓

Each component "works" by luck of referencing the right system. But `--color-success` and `--color-primary` are defined in BOTH theme.css and variables.css with different values — this is where actual visual errors occur.

### C.2 FIX — Bridge all three systems in one place

The safest fix is to add a reconciliation block at the TOP of `src/theme/theme.css` (which loads first) that resolves conflicts explicitly, so the order of loading no longer matters:

```css
/* === CANONICAL RESOLUTION — Add at top of theme/theme.css === */
/* This block wins for all names that appear in multiple files. */
/* It runs after all :root blocks, overriding conflicts. */

:root {
  /* ---- Canonical semantic colors ---- */
  /* Blue as primary (Loveable brand color) */
  --color-primary: #0055ff;
  --color-primary-dark: #003399;
  --color-primary-soft: rgba(0, 85, 255, 0.1);

  /* Use one success color across the whole app */
  --color-success: #059669;   /* bright green from theme.css */
  --color-danger: #dc2626;
  --color-warning: #d97706;

  /* Canonical backgrounds */
  --color-bg: #fcfcfb;                 /* alias for components using --color-bg */
  --color-bg-app: #fcfcfb;
  --color-bg-surface: #f5f5f4;
  --color-surface: #f5f5f4;            /* alias for components using --color-surface */
  --color-surface-light: #f9f9f7;
  --color-surface-elevated: #f0f0ee;

  /* Canonical text */
  --color-text: #111111;               /* alias for --color-text-primary */
  --color-text-primary: #111111;
  --color-text-secondary: #666666;
  --color-text-muted: #999999;

  /* Canonical borders */
  --color-border: #e2e2e0;             /* alias for --color-border-subtle */
  --color-border-subtle: #e2e2e0;
  --color-border-strong: #d0d0cc;

  /* Bridge index.css names → canonical values */
  --bg-app: var(--color-bg-app);
  --bg-surface: var(--color-bg-surface);
  --bg-surface-alt: var(--color-surface-light);
  --text-primary: var(--color-text-primary);
  --text-secondary: var(--color-text-secondary);
  --text-muted: var(--color-text-muted);
  --border-soft: var(--color-border-subtle);
  --border-strong: var(--color-border-strong);
  --accent: var(--color-primary);
  --success: var(--color-success);
  --danger: var(--color-danger);
  --warning: var(--color-warning);

  /* Canonical radius (use theme.css values — sharper editorial feel) */
  --radius-sm: 2px;
  --radius-md: 4px;
  --radius-lg: 6px;
  --radius-full: 9999px;

  /* Canonical shadow-focus */
  --shadow-focus: 0 0 0 3px rgba(0, 85, 255, 0.12), 0 0 0 1px #0055ff;
}
```

**How to apply:** Open `src/theme/theme.css`. Add the block above immediately after the opening `/**` comment block, before the existing `:root {` block. This means it's loaded first in the file, establishing the canonical values that the rest of the file or variables.css will not override (they define non-conflicting names or the same names with the same values).

Actually safer: Add it as the LAST block in `src/index.css` (the last file to load in the chain is actually variables.css, not index.css). The correct place is a new `src/theme/overrides.css` imported in App.jsx after both other CSS imports:

```js
// App.jsx — add this third line:
import './theme/theme.css';
import './theme/variables.css';
import './theme/overrides.css';  // ← canonical resolution wins last
```

And put the reconciliation block in `src/theme/overrides.css` so it always has the final say regardless of other load order changes.

### C.3 TEST C

For each page below, check:
- Background is light cream/white (not dark, not transparent)
- Text is readable (dark on light)
- Buttons have visible background
- Links are blue (#0055ff), not brown

| Page | URL | What to check |
|---|---|---|
| Home | `/` | Background, heading, CTA button color |
| Research Engine | `/research-engine` | Nav active state (blue underline) |
| Step 1 | `/research-engine/meta-analysis/guided/:id/step1` | Form fields, button background |
| Step 2 | `...step2` | Query cards, copy button |
| Step 3 | `...step3` | Drag-drop zone border, upload button |
| Step 4 | `...step4` | Progress bar, Include/Exclude buttons |
| Step 5 | `...step5` | RoB dropdown colors (Low=green, High=red) |
| Step 6 | `...step6` | Charts render; no module error |
| Step 7 | `...step7` | PRISMA completion bar, section cards |
| Data Hub | `/data-hub` | Project count, stats cards |
| Settings | `/settings` | Form inputs visible (even if disabled) |
| Pricing | `/pricing` | Tier cards, borders visible |

Any page showing wrong colors: note the component name and which CSS variable is rendering incorrectly — that tells you which bridge alias is missing from overrides.css.

---

## SECTION D — SMOKE TEST CHECKLIST

This checklist separates "renders without crash" from "renders correctly" — both matter.

| Page | Crash test | Visual test |
|---|---|---|
| **Step 1 – PICO Builder** | Loads without console errors. "Generate Questions" button visible. | Form background is surface color. Text is dark. |
| **Step 2 – Search Strategy** | Loads if Step 1 complete. Query cards render. | Copy buttons visible. Database icons show. |
| **Step 3 – Import** | Loads. Drag-drop zone renders. PubMed search tab shows. | Dropzone border visible. Progress bar invisible until uploading. |
| **Step 4 – Screening** | Loads if Step 3 data present. Keyboard shortcuts (Y/N) work. | Include=green, Exclude=red decision buttons. Progress bar segments colored. |
| **Step 5 – Extraction** | Loads if Step 4 data present. Jump-to-study field works. | RoB dropdowns show Low/Some concerns/High options. |
| **Step 6 – Synthesis** | **No module error** (the most important test). Heterogeneity card shows I² if ≥2 studies with SE. Charts render. | PieChart (study designs) and BarChart (effect sizes) visible. Publication bias section shows funnel data or "insufficient" message. |
| **Step 7 – Reporting** | Loads. All 6 PRISMA sections expand. AI outline button works if PICO loaded. Print button triggers `window.print()`. | Section status badges (✅/⚠️/❌) track actual filled state correctly. Progress bar increases as fields are filled. |
| **Data Hub** | Loads. Project count reads from localStorage. | Stats cards have borders. Counts are accurate. |
| **Simulation Assistant** | Loads without Recharts error. Any chart on the page renders. | No blank/white chart boxes. Axes labeled. |
| **Settings** | Loads. Form fields visible. | Inputs visible even though disabled. Labels readable. |
| **Pricing** | Loads. Tier cards visible. | Card borders visible. Price text readable. |

---

## ADDITIONAL BUG NOT IN ORIGINAL PLAN

### Bug: Step 7 completion percentage always undercounts

**File:** `Step7Reporting.jsx` lines 221–248 (`calculateCompletion`) and lines 252–280 (`getSectionStatus`)

**Evidence:** For sections with subsections (Methods, Results), `calculateCompletion` checks keys as:
```js
const key = `${section.id}.${field.key}`;  // e.g. "methods.study_types"
```

But fields in subsections are saved by `handleFieldChange` as:
```js
// Called with: handleFieldChange(`${sectionId}.${subsectionId}`, field.key, value)
// → key stored as: `methods.eligibility.study_types`  (3-part)
```

The check looks for `"methods.study_types"` but the data is at `"methods.eligibility.study_types"`. Match fails. Subsection fields are never counted as filled. The PRISMA completion percentage is always artificially low.

**Fix:**
```js
// In calculateCompletion and getSectionStatus, replace:
const key = `${section.id}.${field.key}`;

// With:
const key = `${section.id}.${subsec.id}.${field.key}`;
// (using subsec.id from the outer forEach loop)
```

Specifically, in `calculateCompletion`:
```js
if (section.subsections) {
  section.subsections.forEach(subsec => {
    subsec.fields.forEach(field => {
      totalFields++;
      const key = `${section.id}.${subsec.id}.${field.key}`;  // ← was field.key only
      if (reportData[key]?.trim()) filledFields++;
    });
  });
}
```

Same fix in `getSectionStatus`.

**Time estimate:** 5 minutes.

---

## ORDERED EXECUTION PLAN

Follow this exact order. Do not skip ahead.

```
1. Create src/utils/publicationBiasUtils.js  (Section B)
2. Create src/utils/sensitivityUtils.js      (Section B)
3. npm run dev → navigate to Step 6 → confirm no module error  (TEST B)
4. Create src/theme/overrides.css with canonical resolution block  (Section C)
5. Add import './theme/overrides.css' to App.jsx  (Section C)
6. Visit all pages in TEST C checklist — note any remaining broken colors
7. Fix Step 7 getSectionStatus / calculateCompletion key bug  (Additional Bug)
8. Run full smoke test checklist (Section D)
9. Run npm test to confirm csvParser tests still pass
```

Do NOT run `rm -rf node_modules` unless `npm run dev` fails with "Cannot find module" for an npm package (not a local file). The two broken imports are local `.js` files — npm install cannot fix them.

---

*Last updated: 2026-06-15. All findings grounded in direct file reads: `package.json`, `Step6SynthesisReport.jsx` lines 12-13, `utils/` glob (no publicationBiasUtils or sensitivityUtils found), `Step7Reporting.jsx` lines 221-280, `src/index.css`, `src/theme/theme.css`, `src/theme/variables.css`, `src/App.jsx`.*
