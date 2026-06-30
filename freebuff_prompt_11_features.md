# Freebuff Prompt — 5 High-Impact Features

## CONTEXT

Stack: React/Vite frontend + Express TypeScript backend (`server.ts`). All API calls use relative URLs. Dark theme: `#0a0e27` bg, `#1a1f3a` surfaces, `#00C2A8` teal brand. All previous sessions (RAG, citations, XP, manuscript) are complete. Build on top.

## GROUND RULES

- `tsc --noEmit` zero errors
- All API calls use relative URLs — no localhost
- Every new AI endpoint uses `callAIWithRAG` + `requireAuth` + `buildResearchContext`
- All AI outputs include `citations` via `extractCitations` / `enrichCitations`
- Mobile-responsive

---

## FEATURE 1 — ELICIT-STYLE PAPER EXTRACTION TABLE (LiteratureReview.tsx + server.ts)

**What Elicit does and charges $12/month for:** Takes your research question + a set of papers and fills a structured table — one row per paper, columns like Population, Intervention, Outcome, N, Effect Size, Quality. Sortable, filterable, exportable.

**Quanticle already has:** `LiteratureReview.tsx` with a `result.papers` array (each paper has title, pmid, abstract, year, authors). We just need to run AI extraction on it and render the table.

### 1A. New endpoint (server.ts):

```
POST /api/ai/literature-review/extract-table
Auth: requireAuth
Body: { papers: Array<{pmid, title, abstract, year, authors}>, research_question: string }
Returns: { table: Array<ExtractedRow>, columns: string[] }
```

```typescript
interface ExtractedRow {
  pmid: string;
  title: string;
  year: number;
  authors: string;
  // AI-extracted fields:
  population: string;       // Who was studied
  intervention: string;     // What was done / treatment
  outcome: string;          // What was measured
  sample_size: string;      // N= (may be "not reported")
  effect_size: string;      // Key numeric finding with units
  study_design: string;     // RCT, cohort, case-control, in vitro, etc.
  quality: 'high' | 'medium' | 'low' | 'unclear';
  key_quote: string;        // One verbatim sentence from abstract supporting the main finding
}
```

Logic:
```typescript
app.post('/api/ai/literature-review/extract-table', requireAuth, async (req: any, res) => {
  const { papers, research_question } = req.body;
  if (!papers?.length) return res.status(400).json({ error: 'No papers provided' });

  const ctx = await buildResearchContext(req.user.id);

  // Process in batches of 5 to avoid token limits
  const batchSize = 5;
  const allRows: ExtractedRow[] = [];

  for (let i = 0; i < papers.length; i += batchSize) {
    const batch = papers.slice(i, i + batchSize);
    const extractPrompt = `Research question: "${research_question}"

Extract structured data from these paper abstracts. For each paper, fill in all fields as accurately as possible. Use "Not reported" if the abstract doesn't mention it.

Papers:
${batch.map((p: any, idx: number) => `[${idx + 1}] PMID:${p.pmid} "${p.title}" (${p.year})
Authors: ${p.authors}
Abstract: ${p.abstract || 'Not available'}`).join('\n\n')}

Return ONLY a JSON array with one object per paper:
[{
  "pmid": "string",
  "title": "string",
  "year": number,
  "authors": "FirstAuthor et al.",
  "population": "Who was studied (species, cell type, age, condition)",
  "intervention": "What treatment, drug, or procedure was applied",
  "outcome": "Primary outcome measured",
  "sample_size": "N=X or 'Not reported'",
  "effect_size": "Key numeric result with units or direction (e.g., '40% increase', 'p<0.05', 'OR=1.8')",
  "study_design": "RCT | Cohort | Case-control | In vitro | In vivo | Review | Meta-analysis | Case report",
  "quality": "high | medium | low | unclear",
  "key_quote": "One verbatim sentence from the abstract"
}]`;

    const result = await callAIWithRAG(
      research_question,
      extractPrompt,
      'You are a systematic review data extractor. Return only valid JSON arrays.',
      'extraction-table',
      ctx,
      false,
      0  // no RAG retrieval needed — papers are already provided
    ) as string;

    try {
      const jsonMatch = result.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const rows = JSON.parse(jsonMatch[0]);
        allRows.push(...rows);
      }
    } catch { /* skip malformed batch */ }
  }

  res.json({
    table: allRows,
    columns: ['title', 'year', 'study_design', 'population', 'intervention', 'outcome', 'sample_size', 'effect_size', 'quality', 'key_quote'],
    research_question,
  });
});
```

### 1B. ExtractionTable component — add inside LiteratureReview.tsx

After the synthesis section, add an "Evidence Table" tab:

```tsx
// Tab buttons: "Synthesis" | "Evidence Table" | "Papers"
// Evidence Table tab shows:

{extractionLoading && (
  <div className="flex items-center gap-2 text-sm text-gray-400">
    <Loader2 className="w-4 h-4 animate-spin text-[#00C2A8]" />
    Extracting data from {result.papers.length} papers...
  </div>
)}

{extractionTable && (
  <div className="overflow-x-auto">
    {/* Filter bar */}
    <div className="flex gap-2 mb-3 flex-wrap">
      {['All', 'RCT', 'Cohort', 'In vitro', 'In vivo', 'Review'].map(filter => (
        <button key={filter}
          onClick={() => setTableFilter(filter)}
          className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${tableFilter === filter ? 'bg-[#00C2A8] text-black border-[#00C2A8]' : 'border-[#2a3050] text-gray-400 hover:border-[#00C2A8]'}`}>
          {filter}
        </button>
      ))}
      <button onClick={exportTableCSV} className="ml-auto text-[11px] text-[#00C2A8] hover:underline flex items-center gap-1">
        <Download className="w-3 h-3" /> Export CSV
      </button>
    </div>

    <table className="w-full text-xs border-collapse">
      <thead>
        <tr className="border-b border-[#2a3050]">
          {['Paper', 'Design', 'Population', 'Intervention', 'Outcome', 'N', 'Effect', 'Quality'].map(col => (
            <th key={col} className="text-left py-2 px-2 text-[10px] font-mono text-gray-500 uppercase tracking-wider whitespace-nowrap">
              {col}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {filteredRows.map((row, i) => (
          <tr key={row.pmid} className={`border-b border-[#1a1f3a] hover:bg-[#1a1f3a]/50 ${i % 2 === 0 ? '' : 'bg-[#0a0e27]/30'}`}>
            <td className="py-2 px-2 max-w-[160px]">
              <a href={`https://pubmed.ncbi.nlm.nih.gov/${row.pmid}/`} target="_blank" rel="noopener noreferrer"
                 className="text-[#00C2A8] hover:underline line-clamp-2 text-[11px]">
                {row.title}
              </a>
              <span className="text-gray-600 text-[10px] block">{row.authors} · {row.year}</span>
            </td>
            <td className="py-2 px-2 whitespace-nowrap">
              <span className="bg-[#2a3050] text-gray-300 text-[10px] px-1.5 py-0.5 rounded font-mono">{row.study_design}</span>
            </td>
            <td className="py-2 px-2 text-gray-300 max-w-[120px]"><span className="line-clamp-2">{row.population}</span></td>
            <td className="py-2 px-2 text-gray-300 max-w-[120px]"><span className="line-clamp-2">{row.intervention}</span></td>
            <td className="py-2 px-2 text-gray-300 max-w-[120px]"><span className="line-clamp-2">{row.outcome}</span></td>
            <td className="py-2 px-2 text-gray-400 whitespace-nowrap font-mono">{row.sample_size}</td>
            <td className="py-2 px-2 text-white font-medium whitespace-nowrap">{row.effect_size}</td>
            <td className="py-2 px-2">
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                row.quality === 'high' ? 'bg-emerald-900/40 text-emerald-400' :
                row.quality === 'medium' ? 'bg-amber-900/40 text-amber-400' :
                'bg-red-900/40 text-red-400'
              }`}>{row.quality}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)}

{result && !extractionTable && !extractionLoading && (
  <button
    onClick={handleExtractTable}
    className="flex items-center gap-2 text-sm bg-[#1a1f3a] border border-[#2a3050] hover:border-[#00C2A8] text-white px-4 py-2 rounded-lg transition-colors"
  >
    <TableIcon className="w-4 h-4 text-[#00C2A8]" />
    Extract Evidence Table from {result.papers.length} papers
  </button>
)}
```

Add state: `const [extractionTable, setExtractionTable] = useState<ExtractedRow[] | null>(null)`, `const [extractionLoading, setExtractionLoading] = useState(false)`, `const [tableFilter, setTableFilter] = useState('All')`.

`handleExtractTable` calls `POST /api/ai/literature-review/extract-table` with `result.papers` and `topic`.

`filteredRows` = `tableFilter === 'All' ? extractionTable : extractionTable.filter(r => r.study_design.includes(tableFilter))`.

`exportTableCSV`: uses Papa.unparse or manual CSV join on the table rows, triggers download.

---

## FEATURE 2 — FOLLOW-UP QUESTION CHIPS (AIResponseRenderer.tsx + all AI components)

**What Perplexity does:** 3 suggested follow-up questions appear below every answer as clickable chips. Users click them compulsively.

### 2A. Add follow_up_questions to StructuredAIResponse

In `AIResponseRenderer.tsx`, update the `StructuredAIResponse` interface to include:
```typescript
follow_up_questions?: string[]; // 3 short suggested follow-up questions
```

In the structured JSON instruction in `callAIStructured` (server.ts), add to the JSON schema:
```
"follow_up_questions": ["Question 1?", "Question 2?", "Question 3?"]
```

And add to the instruction: `"Always include follow_up_questions: exactly 3 short, specific follow-up questions the student would logically ask next based on this response."`

### 2B. For non-structured AI responses (plain text endpoints)

Add a separate AI call to generate follow-ups. Create a utility in server.ts:

```typescript
async function generateFollowUpQuestions(topic: string, responseText: string): Promise<string[]> {
  try {
    const prompt = `Based on this AI response about "${topic}", generate exactly 3 short follow-up questions a student researcher would logically ask next. Make them specific, curious, and actionable.
    
Response summary: ${responseText.slice(0, 500)}

Return ONLY a JSON array of 3 strings: ["Question 1?", "Question 2?", "Question 3?"]`;
    
    const result = await callAI(prompt, 'Return only a JSON array of 3 question strings.', 'followup-generator') as string;
    const match = result.match(/\[[\s\S]*?\]/);
    if (match) return JSON.parse(match[0]).slice(0, 3);
    return [];
  } catch { return []; }
}
```

Add `follow_up_questions` to these endpoint responses:
- `POST /api/ai/deep-research` → `follow_up_questions: await generateFollowUpQuestions(question, report.slice(0,500))`
- `POST /api/ai/daily-briefing` → `follow_up_questions`
- `POST /api/ai/copilot/chat` (Helix) → `follow_up_questions`
- `POST /api/protocols` → `follow_up_questions`
- `POST /api/ai/peer-review` → `follow_up_questions`

### 2C. FollowUpChips component (inline in AIResponseRenderer.tsx)

Add to the BOTTOM of `AIResponseRenderer.tsx`, after `CitationStrip`:

```tsx
interface FollowUpChipsProps {
  questions: string[];
  onAsk: (question: string) => void;
}

function FollowUpChips({ questions, onAsk }: FollowUpChipsProps) {
  if (!questions?.length) return null;
  return (
    <div className="mt-3 pt-3 border-t border-[#2a3050]">
      <p className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-2">
        Ask next →
      </p>
      <div className="flex flex-wrap gap-2">
        {questions.map((q, i) => (
          <button
            key={i}
            onClick={() => onAsk(q)}
            className="text-xs text-gray-300 bg-[#2a3050] hover:bg-[#00C2A8]/20 hover:text-[#00C2A8] hover:border-[#00C2A8]/40 border border-[#2a3050] px-3 py-1.5 rounded-full transition-all duration-200 text-left"
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
```

Render `<FollowUpChips questions={response.follow_up_questions} onAsk={onFollowUp} />` at the bottom of `AIResponseRenderer`.

Add `onFollowUp?: (question: string) => void` to `AIResponseRenderer` props. Each component that renders `AIResponseRenderer` passes an appropriate handler:
- In `HelixMascot.tsx`: `onFollowUp={(q) => { setInput(q); handleSend(q); }}` — pre-fills and sends to Helix
- In `LiteratureReview.tsx`: `onFollowUp={(q) => { setTopic(q); handleReview(); }}` — runs a new review
- In `ProtocolGenerator.tsx`: `onFollowUp={(q) => setHelixPrefill(q)}` — opens Helix with the question
- In all others: `onFollowUp={(q) => window.dispatchEvent(new CustomEvent('helix-prefill', { detail: { question: q } }))}` — opens Helix

In `HelixMascot.tsx`, listen for `helix-prefill` events:
```typescript
useEffect(() => {
  const handler = (e: CustomEvent) => {
    setIsOpen(true);
    setInput(e.detail.question);
    // Auto-send after brief delay so the panel opens first
    setTimeout(() => handleSendWithMessage(e.detail.question), 300);
  };
  window.addEventListener('helix-prefill', handler as EventListener);
  return () => window.removeEventListener('helix-prefill', handler as EventListener);
}, []);
```

---

## FEATURE 3 — DATAHUB: AUTO-STATS + SMART CHART AI (DataHub.tsx + server.ts)

**Current state:** DataHub has CSV upload, manual chart type selection, and a 3-sentence AI interpretation.
**Goal:** Make it feel like a free replacement for GraphPad Prism — AI detects the data type, runs the right statistical test, auto-selects the correct chart, explains results at the student's level.

### 3A. Upgrade `/api/ai/data/interpret` (server.ts, line ~2520)

Replace the current simple 3-sentence response with a fully structured analysis:

```typescript
app.post("/api/ai/data/interpret", requireAuth, async (req: any, res) => {
  const { stats, rawData, headers, xKey, yKey } = req.body;
  const ctx = await buildResearchContext(req.user.id);

  const systemPrompt = `You are a biostatistics mentor for a student researcher. Analyze their data and explain everything at their level (${ctx.profile?.reading_level || 'high_school'}).`;

  const userPrompt = `A student uploaded a dataset with ${stats?.rowCount || 'unknown'} rows. 
Columns: ${(headers || []).join(', ')}
Selected X: ${xKey}, Selected Y: ${yKey}
Descriptive stats: ${JSON.stringify(stats, null, 2)}
Sample data (first 5 rows): ${JSON.stringify((rawData || []).slice(0, 5), null, 2)}

Provide a COMPLETE statistical analysis. Return structured JSON blocks covering:
1. DATA TYPE DETECTION: What kind of data is this? (time series, dose-response, before/after, categorical comparison, correlation, survival, etc.)
2. BEST CHART: Which chart type best represents this data and why? (bar, line, scatter, box, heatmap)  
3. STATISTICAL TEST: Which test is most appropriate? (t-test, ANOVA, chi-square, correlation, regression, Mann-Whitney) Why?
4. KEY FINDINGS: What patterns, trends, or anomalies do you see in the descriptive stats?
5. INTERPRETATION: What does this mean in plain English for a student?
6. NEXT STEPS: What should they measure or test next?

Include specific numbers from the stats. Cite methodology papers if relevant [PMID:XXXXXXX].`;

  const structured = await callAIStructured(userPrompt, systemPrompt, 'data-interpret', ctx);

  // Also extract the recommended chart type for auto-switching
  let recommendedChart = 'bar';
  try {
    const chartBlock = structured.blocks?.find((b: any) => b.type === 'text' && (b.content as string)?.toLowerCase().includes('scatter')) ;
    if ((structured.summary || '').toLowerCase().includes('scatter')) recommendedChart = 'scatter';
    else if ((structured.summary || '').toLowerCase().includes('line')) recommendedChart = 'line';
  } catch { /* keep default */ }

  const pmids = extractCitations(structured.summary || '');
  const citations = await enrichCitations(pmids);

  res.json({ structured, recommendedChart, citations });
});
```

### 3B. DataHub.tsx upgrades

**Auto-chart switching:** When AI returns `recommendedChart`, automatically switch the chart type:
```typescript
if (result.data.recommendedChart && result.data.recommendedChart !== chartType) {
  setChartType(result.data.recommendedChart as any);
  // Show a small notification: "AI switched to scatter plot — better for this data"
  setChartSwitchNotice(`AI switched to ${result.data.recommendedChart} chart — better for this data type`);
}
```

**Replace the text interpretation with AIResponseRenderer:**
```tsx
// Replace current aiInterpretation display div with:
{aiResult?.structured && (
  <AIResponseRenderer
    response={aiResult.structured}
    onFollowUp={(q) => window.dispatchEvent(new CustomEvent('helix-prefill', { detail: { question: q } }))}
  />
)}
{aiResult?.citations && <CitationStrip citations={aiResult.citations} />}
```

**Add a "Statistical Analysis" button** — distinct from the current "Interpret Data" button. More prominent, with a beaker icon, labeled "Run Statistical Analysis":
```tsx
<button
  onClick={handleAIInterpret}
  className="flex items-center gap-2 bg-[#00C2A8] hover:bg-[#00a896] text-black font-bold px-4 py-2 rounded-lg text-sm transition-colors"
>
  <FlaskConical className="w-4 h-4" />
  Run Statistical Analysis
</button>
```

**Auto-detect and suggest columns:** When CSV is loaded, automatically set `xAxisKey` and `yAxisKey` to the most reasonable columns. Heuristic: first column that looks like a category/time = X, first numeric column = Y.

Add after CSV parse:
```typescript
// Auto-detect best columns
const firstTextCol = parsedHeaders.find(h => typeof parsedData[0]?.[h] === 'string' || isNaN(Number(parsedData[0]?.[h])));
const firstNumericCol = parsedHeaders.find(h => !isNaN(Number(parsedData[0]?.[h])) && parsedData[0]?.[h] !== '');
if (firstTextCol) setXAxisKey(firstTextCol);
if (firstNumericCol) setYAxisKey(firstNumericCol);
```

---

## FEATURE 4 — SEMANTIC SCHOLAR RELATED PAPERS (PaperManagement.tsx + server.ts)

**What Connected Papers / Semantic Scholar does:** Shows you semantically related papers you didn't know about. Free API, no key needed.

### 4A. New endpoint (server.ts):

```
GET /api/papers/:pmid/related
Auth: requireAuth
Returns: { related: Array<{paperId, title, authors, year, abstract, citationCount, tldr, url}> }
```

```typescript
app.get('/api/papers/:pmid/related', requireAuth, async (req: any, res) => {
  const { pmid } = req.params;
  
  try {
    // Semantic Scholar free API — no key required, rate limit 100 req/5min
    const url = `https://api.semanticscholar.org/graph/v1/paper/PMID:${pmid}/recommendations?fields=title,authors,year,abstract,citationCount,tldr,externalIds&limit=8`;
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Quanticle Research Platform (research@quanticle.app)' }
    });
    clearTimeout(timeout);
    
    if (!resp.ok) {
      return res.json({ related: [] }); // Graceful fallback
    }
    
    const data = await resp.json() as any;
    const related = (data.recommendedPapers || []).map((p: any) => ({
      paperId: p.paperId,
      title: p.title,
      authors: p.authors?.slice(0, 2).map((a: any) => a.name).join(', ') + (p.authors?.length > 2 ? ' et al.' : ''),
      year: p.year,
      abstract: p.abstract?.slice(0, 300),
      citationCount: p.citationCount || 0,
      tldr: p.tldr?.text || null,
      pmid: p.externalIds?.PubMed || null,
      url: `https://www.semanticscholar.org/paper/${p.paperId}`,
    }));
    
    res.json({ related });
  } catch {
    res.json({ related: [] }); // Never crash on Semantic Scholar failure
  }
});
```

### 4B. "Related Papers" panel in PaperManagement.tsx

When a paper is selected/expanded, add a "Related Papers" section below the abstract:

```tsx
// State per paper: relatedPapers, relatedLoading
// Fetch lazily when user clicks "Find Related Papers"

{selectedPaper && (
  <div className="mt-4 pt-4 border-t border-[#2a3050]">
    <div className="flex items-center justify-between mb-2">
      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Related Papers</p>
      {!relatedPapers && !relatedLoading && (
        <button onClick={fetchRelated} className="text-[11px] text-[#00C2A8] hover:underline">
          Find related →
        </button>
      )}
    </div>
    
    {relatedLoading && (
      <div className="flex items-center gap-2 text-xs text-gray-500">
        <Loader2 className="w-3 h-3 animate-spin" /> Searching Semantic Scholar...
      </div>
    )}
    
    {relatedPapers?.map(p => (
      <div key={p.paperId} className="flex items-start gap-2 py-2 border-b border-[#1a1f3a] last:border-0">
        <div className="flex-1 min-w-0">
          <a href={p.url} target="_blank" rel="noopener noreferrer"
             className="text-xs text-[#00C2A8] hover:underline line-clamp-2 font-medium">
            {p.title}
          </a>
          <p className="text-[10px] text-gray-500 mt-0.5">{p.authors} · {p.year} · {p.citationCount} citations</p>
          {p.tldr && (
            <p className="text-[11px] text-gray-400 mt-1 italic">"{p.tldr}"</p>
          )}
        </div>
        {/* Quick-add to library button */}
        {p.pmid && (
          <button
            onClick={() => handleQuickAddPaper(p)}
            className="shrink-0 text-[10px] border border-[#2a3050] hover:border-[#00C2A8] text-gray-400 hover:text-[#00C2A8] px-2 py-1 rounded transition-colors"
          >
            + Add
          </button>
        )}
      </div>
    ))}
    
    {relatedPapers?.length === 0 && (
      <p className="text-xs text-gray-500">No related papers found via Semantic Scholar.</p>
    )}
  </div>
)}
```

`handleQuickAddPaper(p)`: fires `POST /api/papers` with `{ title: p.title, pmid: p.pmid, year: p.year, authors: p.authors }` and updates the papers list.

---

## FEATURE 5 — PEER REVIEW PERSONAS (PaperManagement.tsx + server.ts)

**Current:** One generic peer review. **Upgrade:** Choose which journal reviewer you want, each with different standards.

### 5A. Add `reviewer_persona` to peer review endpoint (server.ts)

```typescript
// In POST /api/ai/peer-review, add persona to request body
const { paperText, title, reviewer_persona = 'general' } = req.body;

const personaPrompts: Record<string, string> = {
  general: 'You are a rigorous peer reviewer for a top scientific journal.',
  nature: `You are a Nature journal reviewer. Nature has the highest bar in science. You expect: genuine novelty that advances the field (not just incremental work), mechanistic insight (not just correlation), broad significance beyond a single niche, flawless methodology, and clear falsifiability. You are direct and demanding. Start with whether this warrants Nature's scope.`,
  plos: `You are a PLOS ONE reviewer. PLOS ONE focuses on methodological rigor, not perceived impact. You evaluate: Is the methodology sound? Are the conclusions supported by the data? Is the study reproducible? You do NOT evaluate novelty or importance — only technical correctness.`,
  cell: `You are a Cell journal reviewer. Cell focuses on molecular and cellular biology with mechanistic depth. You expect: clear molecular mechanism, rigorous genetic/biochemical evidence, compelling figures, and a story arc. You specifically check whether the figures tell a complete mechanistic story.`,
  science: `You are a Science journal reviewer. Science values broad interdisciplinary significance. You ask: Would a physicist or ecologist find this interesting? Is the finding surprising? Does it overturn conventional wisdom? You expect concise, jargon-minimal writing.`,
  isef: `You are an ISEF (Intel Science and Engineering Fair) judge evaluating a high school student's project. You assess: creative ability, scientific thought, thoroughness, skill, and clarity. You are encouraging but rigorous. You note whether the student followed the scientific method and if their conclusions are age-appropriately ambitious.`,
};

const systemPrompt = personaPrompts[reviewer_persona] || personaPrompts.general;
```

### 5B. Persona selector in PaperManagement.tsx

Replace the single "Peer Review" button with a dropdown or button group:

```tsx
{/* Reviewer persona selector */}
<div className="flex items-center gap-2 flex-wrap">
  <span className="text-[10px] text-gray-500 font-mono uppercase">Review as:</span>
  {[
    { id: 'general', label: 'General', icon: '📋' },
    { id: 'nature', label: 'Nature', icon: '🔬' },
    { id: 'plos', label: 'PLOS ONE', icon: '✓' },
    { id: 'cell', label: 'Cell', icon: '🧬' },
    { id: 'science', label: 'Science', icon: '⚡' },
    { id: 'isef', label: 'ISEF', icon: '🏆' },
  ].map(p => (
    <button
      key={p.id}
      onClick={() => setReviewerPersona(p.id)}
      className={`text-[11px] px-2 py-1 rounded border transition-colors ${
        reviewerPersona === p.id
          ? 'bg-[#00C2A8] text-black border-[#00C2A8] font-bold'
          : 'border-[#2a3050] text-gray-400 hover:border-[#00C2A8] hover:text-[#00C2A8]'
      }`}
    >
      {p.icon} {p.label}
    </button>
  ))}
  <button
    onClick={() => handlePeerReview(reviewerPersona)}
    className="ml-2 bg-[#1a1f3a] border border-[#2a3050] hover:border-[#00C2A8] text-white text-xs px-3 py-1.5 rounded-lg transition-colors"
  >
    Run Review
  </button>
</div>
```

Add state: `const [reviewerPersona, setReviewerPersona] = useState<string>('general')`.

Update `handlePeerReview` to pass `reviewer_persona` in the request body.

Show which persona was used in the review result header: `"📋 PLOS ONE Review · [paper title]"`.

---

## VERIFICATION

- [ ] `tsc --noEmit` zero errors
- [ ] `POST /api/ai/literature-review/extract-table` returns `{ table, columns }` array with all fields
- [ ] Evidence Table renders in LiteratureReview with filter buttons and Export CSV
- [ ] Export CSV downloads a real `.csv` file with all rows
- [ ] `follow_up_questions` field exists in `StructuredAIResponse` interface
- [ ] `generateFollowUpQuestions()` function exists in server.ts
- [ ] `follow_up_questions` returned by: deep-research, daily-briefing, helix-chat, protocols, peer-review
- [ ] `FollowUpChips` renders below AIResponseRenderer output
- [ ] Clicking a follow-up chip in Helix pre-fills and sends the question
- [ ] Clicking a follow-up chip elsewhere opens Helix with the question
- [ ] `POST /api/ai/data/interpret` returns `{ structured, recommendedChart, citations }`
- [ ] DataHub shows AIResponseRenderer (not plain text) for AI interpretation
- [ ] DataHub auto-switches chart type when AI recommends a different one
- [ ] DataHub auto-detects X/Y columns on CSV load
- [ ] `GET /api/papers/:pmid/related` calls Semantic Scholar API, returns related papers array
- [ ] "Find related →" button in PaperManagement fetches and shows related papers
- [ ] Related paper has TLDR quote, citation count, year
- [ ] "+ Add" button on related paper adds it to user's library
- [ ] Peer review shows 6 persona buttons
- [ ] Each persona sends different system prompt to AI
- [ ] Review result header shows which persona was used

## REPORT

Every file modified. `tsc --noEmit` output. Show one sample extraction table row as JSON.
