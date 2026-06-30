# Quanticle — Ideas to Make It Absolutely Cracked

## What the folders reveal you should steal

---

## 🔥 TIER 1 — GAME CHANGERS (implement these first)

### 1. E2B Code Interpreter → Real AI-Generated Graphs
**From:** Prettiflow (`src/inngest/web-func.ts` — uses `@e2b/code-interpreter`)
**What it does:** AI writes Python code. E2B runs it in a cloud sandbox. Returns a real chart image — matplotlib, seaborn, plotly, scipy, literally anything.

This is the answer to "make AI generate visuals." Instead of hardcoded Recharts, the AI writes:
```python
import matplotlib.pyplot as plt
import numpy as np

# Plot dose-response curve from the user's data
doses = [0.1, 0.5, 1, 5, 10, 50, 100]
response = [2, 8, 18, 45, 68, 88, 95]
plt.semilogx(doses, response, 'o-', color='teal')
plt.xlabel('Dose (μM)'); plt.ylabel('% Response')
plt.title('Dose-Response Curve'); plt.savefig('output.png')
```
...and gets back `output.png` as a real image.

**Use it in Quanticle for:**
- When user pastes experimental data → AI generates the best chart for that data type
- Dose-response curves, growth curves, Kaplan-Meier plots, heatmaps — all real
- "Plot my results" button in ProjectLogger → AI picks the right visualization and generates it
- Statistical analysis: AI runs scipy.stats, returns p-values AND the actual plot
- Meta-analysis: generate forest plots, funnel plots as real publication-quality images

**E2B free tier:** 100 hours/month sandbox runtime. Enough for a beta.
**npm package:** `@e2b/code-interpreter` (already in Prettiflow)

---

### 2. Semantic Text Splitting → Smarter AI Responses
**From:** Deep Research MCP (`src/ai/text-splitter.ts`)
They built `RecursiveCharacterTextSplitter` that prioritizes: `\n\n → \n → sentences → commas → spaces`. This is how you split PDFs so AI actually understands them instead of cutting in the middle of a sentence.

Current Quanticle: cuts every N chars. Result: AI gets garbage chunks.
With this: chunks split at paragraph/sentence boundaries. AI gets coherent text.

**Implement:** Copy this exact class into Quanticle's PDF pipeline.

---

### 3. Learnings Extraction → Cumulative Research Intelligence
**From:** Deep Research MCP + AI-Research-Skills autoresearch

After EVERY AI operation, extract structured "learnings":
```json
{
  "learnings": [
    "CRISPR-Cas9 shows 40% higher efficiency with guide RNA optimization at 37°C",
    "Three studies show conflicting results on off-target effects in primary cells",
    "Standard protocol uses 48h transfection; two papers argue 24h is sufficient"
  ]
}
```
Store in Supabase. These accumulate across sessions. Future AI calls get injected with past learnings. This is how you make the AI feel like it "remembers everything."

---

### 4. Hypothesis State Machine
**From:** AI-Research-Skills `research-state.yaml`

Every Quanticle project should have a tracked hypothesis with states:
`pending → active → supported | refuted | inconclusive`

Show a visual hypothesis tracker in ProjectLogger:
- Student writes "I hypothesize that X causes Y"
- Quanticle tracks every experiment log against this hypothesis
- After 3+ logs, Autopilot runs the outer loop: "Your last 4 experiments suggest H1 is SUPPORTED. Evidence: logs #3, #5, #7."
- The hypothesis card shows a confidence meter that fills up as evidence accumulates

---

### 5. Manuscript Generator
**From:** ULTRA_ADVANCED_RESEARCH_SYSTEM.md (already in the folder, ~2500 lines)

One button: "Draft My Paper" → Quanticle reads ALL of the user's:
- Experiment logs (Methods + Results)
- Saved papers (Introduction + Background)
- Protocol (Methods section)
- AI analysis results (Discussion)

And generates a ~3000-word draft with real sections: Abstract, Introduction, Methods, Results, Discussion, References. Export as DOCX.

This is the **#1 reason a student would pay for Quanticle.** No competitor at the student level does this well.

---

## 🚀 TIER 2 — MAJOR DIFFERENTIATORS

### 6. Competitor Feature: Scite.ai → Smart Citations
Scite.ai charges $20/month to tell you if a paper was *supported*, *contradicted*, or *mentioned* by other papers.

Quanticle can approximate this for free:
- After adding a paper, search PubMed for papers that cite it (use `elink.fcgi?dbfrom=pubmed&linkname=pubmed_pubmed_citedin`)
- Run AI on a sample of citing papers: "Does this paper support or contradict PMID:XXXXX?"
- Show a badge: 🟢 12 supporting / 🔴 3 contradicting / ⚪ 47 mentioning

Students will lose their minds over this. It's completely free to build.

---

### 7. Competitor Feature: Connected Papers → Visual Literature Map
Connected Papers ($6/month) shows a graph of semantically similar papers.

Quanticle already HAS the D3 citation graph. Upgrade it:
- Node size = number of citations
- Node color = year (teal = recent, gray = old)
- Edge thickness = how often they cite each other
- Click a node → show abstract sidebar
- "Expand" button: fetch 5 semantically similar papers from Semantic Scholar API (free)
- The graph GROWS as you research

This turns paper management from a table into an explorable research universe.

---

### 8. Competitor Feature: SciSpace → AI Explains Figures
SciSpace ($12/month) lets you click any figure in a PDF and ask the AI to explain it.

For Quanticle: when a PDF is uploaded, use the vision capability to detect figures, let the user click one and ask "explain this graph." The figure image is sent directly to the AI with context from the surrounding text.

---

### 9. Research Streak + Contribution Heatmap
**Copied from:** GitHub + Duolingo

52×7 grid of squares in the profile section. Teal = active research day. Shows:
- Current streak: 🔥 14 days
- Longest streak: 31 days
- Total active days this year: 87

One SQL query: `SELECT DATE(created_at), COUNT(*) FROM experiment_logs WHERE user_id = ? GROUP BY DATE(created_at)`

**This single feature will make students open the app every day.** It's 40 lines of code.

---

### 10. Live Data Import → AI Instant Analysis
**From:** DATA_HUB_ENHANCEMENT_PLAN.md

User pastes a CSV or uploads an Excel file anywhere in Quanticle → AI instantly:
1. Detects the data type (time series, categorical, survival data, dose-response)
2. Runs the right statistical test automatically (t-test, ANOVA, chi-square, etc.)
3. Generates the correct chart (via E2B Python — see #1)
4. Writes a 3-sentence interpretation: "Your data shows a statistically significant increase (p=0.023) in cell viability at 48h compared to control..."

This replaces GraphPad Prism for students. GraphPad costs $400/year. Quanticle does it free.

---

## ⚡ TIER 3 — POLISH THAT MAKES IT FEEL PREMIUM

### 11. Real-Time Progress for Deep Research
**From:** Deep Research MCP `progress-manager.ts`

Instead of a spinner, show a live step-by-step progress feed during deep research:
```
✅ Research plan generated (4 key questions)
⏳ Searching PubMed: "CRISPR efficiency optimization" — 847 results
✅ Fetching top 12 papers...
⏳ Analyzing paper 7/12: "Guide RNA optimization for Cas9..."
✅ Draft synthesis complete
⏳ Running verification pass...
```
Stream these via SSE. The deep research MCP already has this exact infrastructure.

---

### 12. LRU Caching for AI Responses
**From:** Deep Research MCP (uses `lru-cache` package)

Same query = same expensive AI call = wasted money + slow UX.
Cache the last 50 AI responses in memory. If the user asks the same thing twice, return instantly.
For PubMed searches: cache results for 24 hours in Supabase.

---

### 13. "What Would Nature Say?" Peer Review Mode
Give the peer review a persona: Nature Reviewer, Science Reviewer, Cell Reviewer. Each has different standards and tone. Nature: brutal. PLOS ONE: methodologically focused. This makes the tool feel playful and educational simultaneously.

---

### 14. Keyboard-First Everything
**From:** Prettiflow (Linear-style)
- `G D` → Dashboard
- `G P` → Papers  
- `G L` → Lab Logger
- `N` → New log entry
- `Cmd+Enter` → Submit any form
- `Esc` → Close any panel
Show a keyboard shortcuts cheat sheet (press `?`)

---

### 15. Export Everything, Always
Every output in Quanticle should have:
- Copy as Markdown
- Export as DOCX
- Export as PDF
- Copy citation (APA/MLA/Vancouver)

Research tools live and die by export quality. If students can paste Quanticle output directly into their paper, they will never leave.

---

## PRIORITY ORDER FOR THE NEXT PROMPT:

1. **E2B Code Interpreter** for real AI-generated graphs (Tier 1 #1)
2. **Manuscript Generator** from logs+papers+protocols (Tier 1 #5)
3. **Smart Citations** (Scite.ai clone, free) (Tier 2 #6)
4. **Research Streak + Heatmap** (Tier 3 #9) — 40 lines, massive retention
5. **Live Deep Research Progress** via SSE (Tier 3 #11)
6. **Hypothesis State Machine** (Tier 1 #4)
7. **Semantic Text Splitter** from deep-research-mcp (Tier 1 #2)
8. **CSV → AI instant analysis + chart** (Tier 2 #10)
