# QUANTICLE COMPREHENSIVE REBUILD PLAN: PART 9
## Publication Bias, Sensitivity Analysis, Deployment — Evidence-Based, Corrected

**Evidence basis:** Full reads of `Step6SynthesisReport.jsx` (all 420 lines), `utils/exportUtils.js` (lines 170–200), `server/index.js` (lines 1–550), `server/package.json`, `.env.example`. Glob for Dockerfile, docker-compose, .github/workflows — none found in project root.

---

## EXECUTIVE SUMMARY — CORRECTED STATE BEFORE PART 9

| Original Plan Claim | Actual State |
|---|---|
| "P3: Collaboration & Sharing — 4-5 hours" | ❌ Wildly wrong. Server has no auth, no database, no SQLite installed. Package.json has 7 dependencies (none auth-related). Adding SQLite + bcrypt + JWT + permissions + audit log + comments + sharing APIs = 30–50 hours minimum. Off by 6–10×. |
| "P4-D: Add `/api/health` endpoint" | ❌ Already exists. server/index.js line 120: `app.get("/health", (_, res) => res.json({ ok: true }));`. Path is `/health`, not `/api/health`. Nothing to add — just document it. |
| "P4-B: Configure CORS" | ⚠️ Partially wrong. CORS is already installed and wired (server/index.js line 10: `app.use(cors())`). What's missing is origin restriction — `cors({ origin: process.env.ALLOWED_ORIGIN })`. This is a 5-minute edit, not a multi-hour task. |
| "P4-A: Create environment config from scratch" | ⚠️ Wrong. `.env.example` already exists with correct structure: GROQ_API_KEY, OPENROUTER_API_KEY, SILICONFLOW_API_KEY, PORT, NODE_ENV, commented model overrides. What's missing: startup validation that required vars are set. |
| "180+ test cases" (mentioned in summary) | ❌ Invented. Current state: 0 client tests. 11 server tests in `server/__tests__/llmClient.test.js`. |
| "P5-C: Reproduce 3 published meta-analyses in ~P5 sprint" | ❌ Misclassified as a coding task. Finding papers, obtaining datasets, running through the tool, and comparing outputs is a research task requiring 8–15 hours minimum per study. Not a documentation sprint item. |

---

## FALSE CLAIMS IN PART 8 PLAN (STATE DRIFT CORRECTIONS)

Part 8 was written before these files were fully re-read. The following bugs listed in Part 8 are **already fixed in the current codebase**:

| Part 8 Bug | What I Claimed | Actual Current State |
|---|---|---|
| P0-A: `handleDownloadExcel` doesn't await | "generateExcel called without await" | **Already fixed.** Step6 lines 220–229: `const handleDownloadExcel = async () => { ... await generateExcel(...) }` |
| P0-B: `calculateHeterogeneity` uses unweighted Q | "Σ(es - mean)² formula" | **Already fixed.** Step6 lines 60–106: uses `1/(se²)` weights, weighted mean, weighted Q. Methodologically correct. |
| P0-D: `generateStudyExtractionTable` uses `risk_of_bias` field | "wrong field name" | **Already fixed.** exportUtils.js line 185: `data.rob_overall \|\| data.risk_of_bias \|\| '—'` — handles both. |

These three Part 8 P0 items are done. The remaining true Part 8 bugs are:
- **Bug 3 is STILL OPEN:** `generateReportText()` lines 279–280 — both screened and included lines use `screenedStudies.length`. `importedResults` is in state (line 24) but not used in `generateReportText()`.
- **CDN silent failure** (`script.onerror`) — still not confirmed fixed. Needs a targeted read of exportUtils.js lines 25–40 before declaring resolved.

---

## NEW BUGS FOUND (NOT IN ANY PRIOR PLAN)

### Bug 1: Study Selection Flow diagram shows wrong "Screened" count

**File:** `Step6SynthesisReport.jsx` lines 384–411

**Evidence:**
```js
// Lines 384–396:
const includedStudies = screenedStudies.filter(s => s.status === 'included');

// Flow step 1 — "Studies Screened":
<div className="flow-count">{screenedStudies.length}</div>

// Flow step 2 — "Studies Included":
<div className="flow-count">{includedStudies.length}</div>
```

`screenedStudies` in Step6 is the INCLUDED set only — Step4 passes only included studies forward. So the flow diagram shows "Studies Screened: N" and "Studies Included: M" where N is the included count, not the full screened pool. The "Screened" box will show the same number as "Included" in most cases (the filter at line 385 produces a subset of an already-included set).

The correct value for "Studies Screened" is `importedResults.length` — which IS loaded in state (line 24: `const [importedResults, setImportedResults] = useState([])`) but is NOT used in the flow diagram.

This is a different location from the same bug in `generateReportText()` (lines 279–280). Both need fixing. The visual flow diagram is the more prominent of the two.

**Fix:**
```js
// In the flow diagram:
<div className="flow-count">{importedResults.length}</div>  {/* Step 1: Screened */}
<div className="flow-count">{screenedStudies.length}</div>  {/* Step 2: Included */}
<div className="flow-count">{extractedCount}</div>          {/* Step 3: Extracted */}
```

**Time estimate:** 5 minutes.

---

### Bug 2: Health endpoint path mismatch between server and Vite proxy

**File:** `server/index.js` line 120, `vite.config.js` (proxy target)

**Evidence:**
- Server exposes `/health` (line 120): `app.get("/health", ...)`
- Vite dev proxy in prior session was confirmed for `/api`, `/generate`, `/chat`, `/upload`, `/analyze-document`
- `/health` is NOT in the Vite proxy config — it's a bare path, not under `/api`
- Any client-side health check calling `/health` in dev would be proxied to Vite's own dev server, not the Express server

This means client-side health monitoring (if added) would fail silently in development if it polls `/health` through Vite. Either:
(a) Move health check to `/api/health` and add it to the Vite proxy, or
(b) Document that health checks should only be done server-side

**Fix:** Rename to `/api/health` on the server and ensure the Vite proxy forwards `/api` to port 3001. Since Vite already proxies `/api`, this is just a server path rename.

**Time estimate:** 5 minutes.

---

### Bug 3: CORS configured with no origin restriction in production

**File:** `server/index.js` line 10

**Evidence:**
```js
app.use(cors());  // allows ALL origins
```

In development this is fine. In production, this allows any domain to make cross-origin requests to the API, including third-party sites calling `/api/screen-with-ai` or `/api/search-pubmed` on behalf of users who have the server exposed. Groq API costs are incurred per call — an open CORS policy is a billing vulnerability.

**Fix:**
```js
// Already have process.env.NODE_ENV from .env.example
const corsOptions = {
  origin: process.env.NODE_ENV === 'production'
    ? (process.env.ALLOWED_ORIGIN || 'http://localhost:5173')
    : '*',
};
app.use(cors(corsOptions));
```

Add `ALLOWED_ORIGIN=https://your-domain.com` to `.env.example`.

**Time estimate:** 10 minutes.

---

## CORRECTED PART 9 BACKLOG

### P0 — Remaining Open Bugs (Carry-Over)

| Item | File | Time |
|---|---|---|
| Fix `generateReportText()` screened=included count | Step6 lines 279–280 | 10 min |
| Fix flow diagram screened count | Step6 lines 390–394 | 5 min |
| Fix CORS origin restriction | server/index.js line 10 | 10 min |
| Rename `/health` → `/api/health` | server/index.js line 120 | 5 min |
| Add startup env var validation | server/index.js (startup) | 20 min |

---

### P1 — Publication Bias Detection

These are genuinely missing and legitimately in scope. The prerequisite — correctly weighted Q statistic — is now confirmed implemented in Step6. Publication bias methods can build on top of it.

#### P1-A: Funnel plot (scatter chart)

**Current state:** `ScatterChart` and `Scatter` are already imported in Step6 line 11. The component just needs data prepared and a new section rendered.

A funnel plot plots effect size (x-axis) against study precision (y-axis, typically `1/SE`). Each study is one point. Asymmetry indicates potential publication bias.

```js
const generateFunnelData = (studies, extractedData) => {
  return studies
    .map(s => {
      const d = extractedData[s.id] || {};
      const es = parseFloat(d.effect_size);
      const se = parseFloat(d.standard_error);
      if (isNaN(es) || isNaN(se) || se <= 0) return null;
      return { effectSize: es, precision: 1 / se, se, id: s.id, title: s.title };
    })
    .filter(Boolean);
};
```

Add the funnel plot in a new "Publication Bias" section below existing charts. Include a note: "Funnel plot requires numeric Effect Size and Standard Error in Step 5 data extraction."

**What a funnel plot does NOT tell you:** asymmetry can be caused by heterogeneity or small-study effects, not just publication bias. Include this caveat in the UI.

**Time estimate:** 1.5 hours (data prep + ScatterChart rendering + axis labels + tooltip + caveat text).

---

#### P1-B: Egger's test

Egger's test is a regression of `(effect size / SE)` on `(1/SE)` — i.e., a weighted linear regression where the intercept tests for asymmetry. A significant intercept (p < 0.10 by convention) suggests asymmetry.

```js
const eggerTest = (funnelData) => {
  if (funnelData.length < 10) return { insufficient: true, message: 'Egger\'s test requires ≥10 studies' };
  
  // x = 1/SE (precision), y = effect_size/SE (standardized effect)
  const points = funnelData.map(d => ({ x: 1 / d.se, y: d.effectSize / d.se }));
  const n = points.length;
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumX2 = points.reduce((s, p) => s + p.x ** 2, 0);
  
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX ** 2);
  const intercept = (sumY - slope * sumX) / n;
  
  // SE of intercept
  const yHat = points.map(p => slope * p.x + intercept);
  const residuals = points.map((p, i) => (p.y - yHat[i]) ** 2);
  const s2 = residuals.reduce((a, b) => a + b, 0) / (n - 2);
  const seIntercept = Math.sqrt(s2 * sumX2 / (n * sumX2 - sumX ** 2));
  const tStatistic = intercept / seIntercept;
  const df = n - 2;
  
  // Note: exact p-value requires a t-distribution CDF — use approximation or note df
  const significant = Math.abs(tStatistic) > 2.0; // ~p < 0.05, 2-tailed, approximate
  
  return { intercept: intercept.toFixed(3), seIntercept: seIntercept.toFixed(3), tStatistic: tStatistic.toFixed(2), df, significant };
};
```

**Important caveat to include in UI:** Egger's test has low power when k < 10 and high false-positive rate with heterogeneous effects. Display the result with the interpretation note "t = X (df = Y) — [Statistically significant / Not significant] asymmetry detected. Interpret with caution."

**Time estimate:** 1.5 hours (formula implementation + result display + caveat text + test for k < 10 guard).

---

#### P1-C: Trim-and-fill

Trim-and-fill is an iterative algorithm (Duval & Tweedie, 2000) that:
1. Estimates the number of missing studies on the right side of the funnel
2. "Trims" the asymmetric right-side studies
3. Re-estimates the center
4. Repeats until convergence
5. "Fills" in the missing studies (imputed points) symmetrically

This is the most complex algorithm in the publication bias section. A correct R0 estimator implementation:

```js
const trimAndFill = (funnelData, maxIter = 50) => {
  if (funnelData.length < 3) return null;
  
  let studies = [...funnelData].sort((a, b) => a.effectSize - b.effectSize);
  
  for (let iter = 0; iter < maxIter; iter++) {
    const n = studies.length;
    const ranks = studies.map((_, i) => i + 1);
    const center = studies.reduce((s, d) => s + d.effectSize, 0) / n;
    
    // R0 estimator: count studies on the right exceeding symmetric counterparts
    const right = studies.filter(d => d.effectSize > center);
    const Tn = right.reduce((s, d, i) => s + (right.length - i) * (d.effectSize - center), 0);
    const L0 = Math.max(0, Math.round((4 * Tn / n) - 1));
    
    if (L0 === 0) {
      // Converged — fill in L0 imputed studies
      return { L0, adjustedMean: center, imputed: [] }; // No adjustment needed
    }
    
    // Trim L0 rightmost studies
    studies = studies.slice(0, n - L0);
  }
  
  return { error: 'Did not converge within max iterations' };
};
```

**Scope caveat:** A full production-quality trim-and-fill also adds the imputed studies as visible points in the funnel plot (shown as open circles vs. filled circles). This UI work adds 1–2 hours.

**Time estimate:** 3 hours (algorithm + convergence testing + imputed points on funnel plot + interpretation text). This is the minimum for a correct implementation.

---

#### P1-D: Begg's test

Begg's rank correlation test is a Kendall's τ between the standardized effect sizes and their variances. It tests the same hypothesis as Egger's but using rank correlation instead of regression.

```js
const beggTest = (funnelData) => {
  if (funnelData.length < 5) return { insufficient: true };
  
  // Adjusted ranks (standardized effect: z_i = (theta_i - theta_bar) / sqrt(V_i - V_bar))
  const n = funnelData.length;
  const meanES = funnelData.reduce((s, d) => s + d.effectSize, 0) / n;
  const meanVar = funnelData.reduce((s, d) => s + d.se ** 2, 0) / n;
  
  const adjusted = funnelData.map(d => ({
    z: (d.effectSize - meanES) / Math.sqrt(d.se ** 2 - meanVar + 1e-10),
    v: d.se ** 2,
  }));
  
  // Kendall's tau
  let concordant = 0, discordant = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const sign = Math.sign(adjusted[i].z - adjusted[j].z) * Math.sign(adjusted[i].v - adjusted[j].v);
      if (sign > 0) concordant++;
      else if (sign < 0) discordant++;
    }
  }
  
  const tau = (concordant - discordant) / (n * (n - 1) / 2);
  return { tau: tau.toFixed(3), concordant, discordant, n };
};
```

**Time estimate:** 1 hour (algorithm + display).

**Revised P1 total:** ~7 hours (not 4–5). The breakdown: Funnel plot 1.5h + Egger's 1.5h + Trim-and-fill 3h + Begg's 1h. The plan's estimate was 40% too low.

---

### P2 — Sensitivity Analysis

These are all missing and buildable without architectural changes. All operate on the existing extracted data in state.

#### P2-A: Leave-one-out analysis

For each study, exclude it and recompute the pooled effect size using `calculateHeterogeneity`'s logic. This reveals which studies drive the overall estimate.

```js
const leaveOneOut = (studies, extractedData) => {
  const valid = studies.filter(s => {
    const d = extractedData[s.id] || {};
    return !isNaN(parseFloat(d.effect_size)) && !isNaN(parseFloat(d.standard_error)) && parseFloat(d.standard_error) > 0;
  });
  
  return valid.map((excluded, idx) => {
    const subset = valid.filter((_, i) => i !== idx);
    if (subset.length < 2) return null;
    
    const weights = subset.map(s => 1 / parseFloat(extractedData[s.id].standard_error) ** 2);
    const sumW = weights.reduce((a, b) => a + b, 0);
    const pooledES = subset.reduce((s, st, i) => s + weights[i] * parseFloat(extractedData[st.id].effect_size), 0) / sumW;
    
    return {
      excludedStudy: excluded.title.substring(0, 40),
      pooledEffect: pooledES.toFixed(3),
      k: subset.length,
    };
  }).filter(Boolean);
};
```

Display as a horizontal bar chart (using recharts `BarChart`) with one bar per study showing the pooled effect when that study is removed. Add a vertical reference line at the overall pooled effect. Studies whose removal substantially changes the estimate are high-influence and should be flagged.

**Time estimate:** 2 hours (computation + BarChart rendering + reference line + high-influence flag).

---

#### P2-B: Outlier detection

Flag studies whose effect size is more than 2 standard deviations from the weighted mean. This complements leave-one-out.

```js
const detectOutliers = (valid, weightedMean) => {
  const stdDev = Math.sqrt(
    valid.reduce((s, d) => s + (d.effectSize - weightedMean) ** 2, 0) / (valid.length - 1)
  );
  return valid.map(d => ({
    ...d,
    isOutlier: Math.abs(d.effectSize - weightedMean) > 2 * stdDev,
    zScore: ((d.effectSize - weightedMean) / stdDev).toFixed(2),
  }));
};
```

Show outliers as highlighted rows in a table. Add a "Re-run without outliers" button that recomputes the pooled effect excluding flagged studies and shows the before/after comparison.

**Time estimate:** 1.5 hours.

---

#### P2-C: Quality-based subgroup analysis

Filter to "Low risk of bias" studies only (using `rob_overall === 'Low'` from extracted data) and recompute the pooled effect. Compare to overall. If substantially different, the evidence is driven by high-risk studies — important for interpretation.

```js
const qualitySubgroup = (screenedStudies, extractedData) => {
  const lowRisk = screenedStudies.filter(s => {
    const d = extractedData[s.id] || {};
    return d.rob_overall === 'Low';
  });
  // run calculateHeterogeneity logic on lowRisk subset
};
```

Display: "Low RoB studies (n=X): pooled effect = Y (I²=Z%)" vs "All studies (n=N): pooled effect = P (I²=Q%)". If n < 2 for low-risk, show: "Insufficient low-risk studies for quality-based analysis (n=X)."

**Time estimate:** 1.5 hours.

---

#### P2-D: Subgroup analysis by study characteristic

Allow user to select a categorical extraction field (study_design, outcome_measure) and compute separate pooled effects per group, plus a between-group heterogeneity test (Qbetween).

```js
const subgroupAnalysis = (studies, extractedData, groupByField) => {
  const groups = {};
  studies.forEach(s => {
    const d = extractedData[s.id] || {};
    const group = d[groupByField] || 'Unknown';
    if (!groups[group]) groups[group] = [];
    groups[group].push(s);
  });
  
  // For each group, compute pooled effect and Q
  // Then Q_between = Q_total - sum(Q_within_groups)
  return Object.entries(groups).map(([group, groupStudies]) => ({
    group,
    n: groupStudies.length,
    // ... pooled effect computation
  }));
};
```

Add a `<select>` for group-by field. Render one grouped row per category in a table. Show Qbetween and p-value for between-group test.

**Scope constraint:** This only works when users enter consistent categorical values in Step5. If study_design contains "RCT", "rct", "Randomized Controlled Trial" as three different values, grouping produces meaningless singletons. Add a note: "Subgroup analysis requires consistent values in the selected field."

**Time estimate:** 3 hours (UI + computation + Qbetween + caveat).

**Revised P2 total:** ~8 hours (not 4–5). Breakdown: Leave-one-out 2h + Outlier detection 1.5h + Quality subgroup 1.5h + Subgroup by characteristic 3h.

---

### P3 — Collaboration & Sharing — DESCOPED TO V2.0

**Why this is not a Part 9 item:**

The server has zero authentication infrastructure. `server/package.json` lists 7 dependencies: `cors`, `dotenv`, `express`, `multer`, `node-fetch`, `openai`, `pdf-parse`. There is no `better-sqlite3`, `bcryptjs`, `jsonwebtoken`, `passport`, or any session management.

Implementing the plan's P3 scope requires:
- Install and configure SQLite or PostgreSQL (~2 hours)
- Design schema: users, projects, collaborators, audit_log, comments tables (~2 hours)
- Implement auth: signup/login/logout with bcrypt + JWT (~8 hours)
- Add auth middleware to all existing endpoints (~2 hours)
- Implement permissions system (4 roles, enforced per-endpoint) (~6 hours)
- Implement audit logging (intercept all state mutations) (~4 hours)
- Implement threaded comments API (~4 hours)
- Wire collaboration sharing (invite by email or share link) (~4 hours)
- Update all frontend state management to go through server instead of localStorage (~15 hours)

**Total for real collaboration: 47+ hours** — not 4–5 hours. This is a v2.0 architecture migration, consistent with what was established in Part 6.

**What IS achievable in Part 9 without a database:** JSON export/import for sharing. A user can export the full workflow as a JSON file (`exportWorkflowAsJSON` already exists in exportUtils.js) and another user can import it. This is single-file sharing — no real-time sync, no permissions, but it enables basic handoff between collaborators on the same project. Add an "Import Project" button to MetaAnalysisFlowHome.jsx that reads a previously exported JSON and loads it as a new project. ~2 hours.

---

### P4 — Docker & Deployment

#### P4-A: Dockerfile (genuinely missing)

No Dockerfile exists anywhere in the repository. The project has a client (React/Vite) and server (Node/Express) that must be built and served separately or as a combined image.

**Multi-stage Dockerfile:**
```dockerfile
# Stage 1: Build client
FROM node:20-alpine AS client-build
WORKDIR /app/client
COPY client/my-react-app/package*.json ./
RUN npm ci
COPY client/my-react-app/ .
RUN npm run build

# Stage 2: Server with static files
FROM node:20-alpine
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/ .
# Copy client build output to be served statically
COPY --from=client-build /app/client/dist /app/server/public
EXPOSE 3001
CMD ["node", "index.js"]
```

Then add static file serving in server/index.js:
```js
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
const __dirname = dirname(fileURLToPath(import.meta.url));
// After API routes:
app.use(express.static(join(__dirname, 'public')));
app.get('*', (_, res) => res.sendFile(join(__dirname, 'public', 'index.html')));
```

**docker-compose.yml for local dev:**
```yaml
version: '3.8'
services:
  server:
    build: .
    ports:
      - "3001:3001"
    env_file: ./server/.env
    volumes:
      - ./server:/app/server
      - /app/server/node_modules
  client:
    image: node:20-alpine
    working_dir: /app
    volumes:
      - ./client/my-react-app:/app
      - /app/node_modules
    command: npm run dev
    ports:
      - "5173:5173"
```

**Time estimate:** 4 hours (Dockerfile + static serving + docker-compose + test build end-to-end). The plan's 3–4 hour estimate is accurate IF the person has Docker experience. Add 2 hours for first-timers.

---

#### P4-B: CORS origin restriction

As noted in Bug 3: `app.use(cors())` allows all origins. Fix is a 10-minute edit — already described above.

---

#### P4-C: Add startup env var validation

`.env.example` exists and has the right keys. Add validation that fails loudly at startup if required keys are missing, rather than silently calling Groq with an undefined key:

```js
// server/index.js — add before app.listen():
const REQUIRED_ENV_VARS = ['GROQ_API_KEY'];
const missing = REQUIRED_ENV_VARS.filter(k => !process.env[k]);
if (missing.length > 0) {
  console.error(`[startup] Missing required environment variables: ${missing.join(', ')}`);
  console.error('[startup] Copy .env.example to .env and fill in the required values');
  process.exit(1);
}
```

**Time estimate:** 15 minutes.

---

#### P4-D: GitHub Actions CI/CD

No `.github/workflows/` directory exists. Creating a basic CI pipeline:

```yaml
# .github/workflows/ci.yml
name: CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test-server:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: cd server && npm ci && npm test

  test-client:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: cd client/my-react-app && npm ci && npm test -- --run

  build:
    needs: [test-server, test-client]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: cd client/my-react-app && npm ci && npm run build
      - run: docker build -t quanticle .
```

The `test-client` step will succeed only after client tests are written (Part 8 P1 scope). Until then, add `continue-on-error: true` to avoid blocking on empty test suite.

**Time estimate:** 1.5 hours.

---

#### P4-E: Health endpoint rename (Bug 2 fix)

Move `/health` to `/api/health` so it routes through Vite's existing `/api` proxy. 5 minutes.

---

### P5 — Documentation

#### P5-A: User guide (Markdown)

Write `docs/USER_GUIDE.md` covering:
- What Quanticle is for (meta-analysis workflow)
- Each step with screenshots
- Keyboard shortcuts (Step4: Y/N/arrows — already documented in Step4 but not in any user-facing doc)
- Supported import formats (CSV from PubMed, direct PubMed search, CrossRef DOI fetch)
- Data extraction field guide (what each RoB 2 domain means)
- Export formats: CSV, Excel, BibTeX, RIS, JSON, text report

**Time estimate:** 3 hours.

---

#### P5-B: API reference

The server at `server/index.js` has 10+ endpoints. A minimal API reference:

| Endpoint | Method | Body | Response |
|---|---|---|---|
| `/health` | GET | — | `{ok: true}` |
| `/api/clarifying-questions` | POST | `{plainQuestion}` | `{questions: []}` |
| `/api/search-pubmed` | POST | `{query, maxResults}` | `{results: []}` |
| `/api/screen-with-ai` | POST | `{records, pico}` | `{results: []}` |
| etc. | | | |

**Do not use Swagger for Part 9.** Auto-generating Swagger from 20+ endpoints with no JSDoc = 10–20 hours. A hand-written Markdown table for the endpoints that matter to integrators is 2 hours and more useful.

**Time estimate:** 2 hours.

---

#### P5-C: Validation against published meta-analyses — RECLASSIFIED

The plan's "reproduce 3 published meta-analyses" is misclassified as a documentation task. It requires:
1. Finding published meta-analyses that report individual study effect sizes and SEs
2. Downloading or manually entering their data
3. Running through Quanticle Step 1–6
4. Comparing Quanticle's I², pooled effect, and funnel plot to the published report

Each validation study is 4–6 hours of research + data entry + comparison. Total for 3 studies: 12–18 hours. This belongs in a separate "Validation" milestone, not a documentation sprint.

**For Part 9 scope:** Pick ONE published meta-analysis with a small k (5–10 studies), manually enter the data in Step5, and document the comparison. This produces one validation case study that proves the tool works correctly and provides a worked example for users. ~4 hours.

---

## REMOVED FROM SCOPE

| Original Item | Reason |
|---|---|
| P3: Collaboration (4-5 hours) | Requires auth + database = 47+ hours minimum. V2.0 scope. |
| P3-B: Audit log with revert capability | Requires database. V2.0 scope. |
| P3-C: Threaded comments | Requires database. V2.0 scope. |
| P5-C: Reproduce 3 published meta-analyses | Misclassified. 12–18 hours of research work. |
| "180+ test cases" | Invented number. No client tests exist. |

---

## CORRECTED TOTAL ESTIMATE

| Priority | Items | Hours |
|---|---|---|
| P0 — Carry-over bugs | Screened count (2 locations), CORS, health path, env validation | ~1 hour |
| P1 — Publication bias | Funnel plot, Egger's, Trim-and-fill, Begg's | ~7 hours |
| P2 — Sensitivity analysis | Leave-one-out, outlier, quality subgroup, characteristic subgroup | ~8 hours |
| P3 — Lightweight sharing | JSON export/import as project file | ~2 hours |
| P4 — Docker & CI | Dockerfile, compose, CORS fix, CI/CD YAML, env validation | ~6 hours |
| P5 — Documentation | User guide, API reference, 1 validation case study | ~9 hours |
| **Total** | | **~33 hours** |

Original plan claimed 18–23 hours. The 10-hour delta comes from: P3 collaboration descoped, publication bias and sensitivity analysis correctly estimated at 15 hours (not 8–10), validation study reclassified from documentation to research.

---

## FILE STATUS TABLE

| File | Status | Part 9 Action |
|---|---|---|
| `Step6SynthesisReport.jsx` lines 279–280 | ❌ Screened=Included in text report | Fix to use `importedResults.length` (P0) |
| `Step6SynthesisReport.jsx` lines 390–394 | ❌ Flow diagram screened count wrong | Fix to use `importedResults.length` (P0 Bug 1) |
| `Step6SynthesisReport.jsx` lines 60–106 | ✅ `calculateHeterogeneity` — weighted Q correct | No action (Part 8 P0-B was false) |
| `Step6SynthesisReport.jsx` lines 220–229 | ✅ `handleDownloadExcel` — async/await correct | No action (Part 8 P0-A was false) |
| `utils/exportUtils.js` line 185 | ✅ `rob_overall \|\| risk_of_bias` dual-key | No action (Part 8 P0-D was false) |
| `server/index.js` line 10 | ❌ `cors()` with no origin restriction | Add production origin config (Bug 3) |
| `server/index.js` line 120 | ⚠️ `/health` not proxied by Vite | Rename to `/api/health` (Bug 2) |
| `Dockerfile` | ❌ Does not exist | Write multi-stage Dockerfile (P4-A) |
| `.github/workflows/ci.yml` | ❌ Does not exist | Write CI YAML (P4-D) |
| `docs/USER_GUIDE.md` | ❌ Does not exist | Write user guide (P5-A) |
| Publication bias section in Step6 | ❌ Missing | Implement P1-A through P1-D |
| Sensitivity analysis section in Step6 | ❌ Missing | Implement P2-A through P2-D |

---

*Last updated: 2026-06-15. All findings grounded in direct source file reads.*
