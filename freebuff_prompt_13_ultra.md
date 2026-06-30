# Freebuff Prompt 13 — ULTRA: Make Quanticle World-Class

## WHAT WE'RE COPYING (AND BEATING)

| Competitor | Their killer feature | We steal it |
|---|---|---|
| **Elicit** ($12/mo) | Upload any PDF, AI answers Q&A from it | Full-text PDF Q&A engine |
| **ResearchRabbit** (free but limited) | Visual network of paper relationships | D3 force-graph in PaperManagement |
| **Readwise Reader** ($8/mo) | Spaced repetition review of papers | Daily paper review queue with XP |
| **Scite.ai** ($20/mo) | Supporting vs contradicting citations | We already have this — expand it |
| **Benchling** (enterprise $$$) | Hypothesis tracking with AI analysis | We have it — extend with trendlines |
| **GraphPad Prism** ($200/yr) | Run real statistical tests on data | E2B Python execution in DataHub |
| **Perplexity Pro** ($20/mo) | Real-time literature alerts | bioRxiv preprint alerting daily |
| **Duolingo** (free) | Daily review habit loop with XP | Paper review + achievement wall |

## GROUND RULES

- `tsc --noEmit` zero errors — non-negotiable
- Every AI endpoint: `callAIWithRAG` + `requireAuth` + `buildResearchContext`
- Every AI response: `extractCitations` + `enrichCitations` returning `[PMID:XXXXXXX]` inline
- All API calls: relative URLs, never localhost
- Mobile-responsive

---

## FEATURE 1 — PDF FULL-TEXT Q&A ENGINE (Elicit-killer)

**Why this is #1:** Students find papers that matter but can't afford journal access. They have the PDF from their school library. Let them upload it and ask "What statistical test did they use?", "What was their sample size?", "Does this support my hypothesis?" — answered directly from the paper text with exact quotes.

### 1A. Install dependencies

```bash
npm install multer pdf-parse
npm install --save-dev @types/multer
```

### 1B. Database migration

```sql
-- Extend papers table for PDF-derived full text
alter table papers add column if not exists pdf_full_text text;
alter table papers add column if not exists pdf_filename text;
alter table papers add column if not exists pdf_page_count integer;
alter table papers add column if not exists pdf_extracted_at timestamptz;
```

### 1C. PDF upload + extract endpoint (server.ts)

Add near the top with other imports:
```typescript
import multer from 'multer';
import pdfParse from 'pdf-parse';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB max
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf') cb(null, true);
    else cb(new Error('Only PDF files are allowed'));
  },
});
```

New endpoint:
```typescript
// POST /api/papers/:id/upload-pdf — Upload PDF, extract full text, re-embed with full content
app.post('/api/papers/:id/upload-pdf', requireAuth, upload.single('pdf'), async (req: any, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No PDF file uploaded' });

    // Verify paper belongs to user
    const { data: paper, error: fetchErr } = await supabaseAdmin
      .from('papers')
      .select('id, title, abstract, user_id')
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .single();
    if (fetchErr || !paper) return res.status(404).json({ error: 'Paper not found' });

    // Extract text from PDF
    let extractedText = '';
    let pageCount = 0;
    try {
      const parsed = await pdfParse(req.file.buffer);
      extractedText = parsed.text.replace(/\s+/g, ' ').trim();
      pageCount = parsed.numpages;
    } catch (pdfErr: any) {
      return res.status(422).json({ error: 'Could not parse PDF. The file may be scanned or protected.' });
    }

    if (extractedText.length < 200) {
      return res.status(422).json({ error: 'PDF appears to be a scanned image. Text extraction failed. Try a text-based PDF.' });
    }

    // Save extracted text to database
    await supabaseAdmin.from('papers').update({
      pdf_full_text: extractedText.slice(0, 100000), // cap at 100k chars
      pdf_filename: req.file.originalname,
      pdf_page_count: pageCount,
      pdf_extracted_at: new Date().toISOString(),
    }).eq('id', req.params.id);

    // Re-embed with full text (first 1500 chars for embedding quality)
    const textToEmbed = `${paper.title}\n\n${paper.abstract || ''}\n\n${extractedText.slice(0, 1200)}`;
    try {
      const embResp = await fetch('https://api-inference.huggingface.co/pipeline/feature-extraction/sentence-transformers/all-MiniLM-L6-v2', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${process.env.HUGGINGFACE_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ inputs: textToEmbed.slice(0, 512) }),
      });
      if (embResp.ok) {
        const embData = await embResp.json();
        const embedding = Array.isArray(embData[0]) ? embData[0] : embData;
        await supabaseAdmin.from('paper_embeddings').upsert({
          paper_id: req.params.id,
          user_id: req.user.id,
          text_chunk: textToEmbed.slice(0, 512),
          embedding,
        });
      }
    } catch { /* embedding failure is non-critical */ }

    res.json({
      success: true,
      page_count: pageCount,
      char_count: extractedText.length,
      filename: req.file.originalname,
      preview: extractedText.slice(0, 300),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'PDF upload failed' });
  }
});

// POST /api/papers/:id/ask — Ask a question answered directly from the paper's full text
app.post('/api/papers/:id/ask', requireAuth, async (req: any, res) => {
  try {
    const { question } = req.body;
    if (!question?.trim()) return res.status(400).json({ error: 'Question is required' });

    const { data: paper } = await supabaseAdmin
      .from('papers')
      .select('id, title, authors, year, abstract, pdf_full_text, user_notes')
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .single();

    if (!paper) return res.status(404).json({ error: 'Paper not found' });

    const hasFullText = paper.pdf_full_text && paper.pdf_full_text.length > 500;
    const textSource = hasFullText ? paper.pdf_full_text : paper.abstract;

    // Smart chunking: find the most relevant section for the question
    // Split into ~1500-char chunks, pick the 3 most keyword-relevant
    const chunks = [];
    if (hasFullText && paper.pdf_full_text) {
      const words = question.toLowerCase().split(/\s+/).filter((w: string) => w.length > 3);
      const chunkSize = 1500;
      const rawChunks = [];
      for (let i = 0; i < paper.pdf_full_text.length; i += chunkSize) {
        rawChunks.push(paper.pdf_full_text.slice(i, i + chunkSize));
      }
      // Score each chunk by keyword overlap
      const scored = rawChunks.map((chunk, idx) => ({
        chunk,
        idx,
        score: words.filter((w: string) => chunk.toLowerCase().includes(w)).length,
      }));
      scored.sort((a, b) => b.score - a.score);
      chunks.push(...scored.slice(0, 3).sort((a, b) => a.idx - b.idx).map(s => s.chunk));
    }

    const relevantText = chunks.length > 0 ? chunks.join('\n\n[...]\n\n') : (textSource || 'No text available');

    const ctx = await buildResearchContext(req.user.id);
    const systemPrompt = `You are a rigorous scientific reading assistant. You answer questions about a specific paper based ONLY on the text provided. If the answer is not in the text, say "This paper doesn't appear to address that directly." Quote the paper directly when possible using "..." quotes. ${CITATION_REQUIREMENT}`;
    
    const userPrompt = `Paper: "${paper.title}" by ${paper.authors || 'Unknown'} (${paper.year || 'n.d.'})

Relevant sections from the paper:
---
${relevantText}
---

Student's question: "${question}"

Answer the question based strictly on this paper's text. Quote directly from the text where possible. If this connects to their research context, mention it.`;

    const structured = await callAIWithRAG(question, userPrompt, systemPrompt, 'paper-qa', ctx, true, 2) as StructuredAIResponse;
    const answerText = structured.summary || structured.blocks?.map((b: any) => typeof b.content === 'string' ? b.content : '').join(' ') || '';
    const pmids = extractCitations(answerText);
    const citations = await enrichCitations(pmids);
    const followUpQuestions = await generateFollowUpQuestions(`"${paper.title}"`, answerText.slice(0, 400));

    res.json({ structured, citations, follow_up_questions: followUpQuestions, source: hasFullText ? 'full_text' : 'abstract_only' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Paper Q&A failed' });
  }
});
```

### 1D. PDF Q&A UI in PaperManagement.tsx

In the paper detail panel, add a collapsible "Ask This Paper" section:

```tsx
{/* PDF Upload + Q&A Panel */}
{selectedPaperDetails && (
  <div className="mt-4 pt-4 border-t border-[#2a3050]">
    <div className="flex items-center justify-between mb-3">
      <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
        <FileSearch className="w-3 h-3 text-purple-400" />
        Ask This Paper
      </p>
      {(selectedPaperDetails as any).pdf_full_text ? (
        <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
          <CheckCircle className="w-3 h-3" />
          Full text loaded ({((selectedPaperDetails as any).pdf_full_text?.length / 1000).toFixed(0)}k chars)
        </span>
      ) : (
        <label className="cursor-pointer text-[10px] text-[#00C2A8] hover:underline flex items-center gap-1">
          <Upload className="w-3 h-3" />
          Upload PDF
          <input
            type="file"
            accept=".pdf"
            className="hidden"
            onChange={handlePdfUpload}
            disabled={pdfUploading}
          />
        </label>
      )}
    </div>

    {pdfUploadProgress && (
      <div className="text-xs text-amber-400 animate-pulse mb-2">{pdfUploadProgress}</div>
    )}

    {/* Q&A interface - always available; better with full text */}
    <div className="flex gap-2 mb-2">
      <input
        type="text"
        value={paperQuestion}
        onChange={(e) => setPaperQuestion(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleAskPaper()}
        placeholder={`Ask anything about "${selectedPaperDetails.title?.slice(0, 40)}..."`}
        className="flex-1 bg-[#0a0e27] border border-[#2a3050] focus:border-purple-500/50 rounded-lg px-3 py-2 text-xs text-gray-200 placeholder-gray-600 outline-none transition-colors"
      />
      <button
        onClick={handleAskPaper}
        disabled={paperQALoading || !paperQuestion.trim()}
        className="bg-purple-600/20 hover:bg-purple-600/40 border border-purple-500/30 text-purple-300 px-3 py-2 rounded-lg text-xs transition-colors disabled:opacity-50 flex items-center gap-1"
      >
        {paperQALoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <MessageSquare className="w-3 h-3" />}
        Ask
      </button>
    </div>

    {/* Quick question chips */}
    {!paperQAResult && !paperQALoading && (
      <div className="flex flex-wrap gap-1.5 mb-2">
        {[
          'What statistical test was used?',
          'What was the sample size?',
          'What are the limitations?',
          'Does this support my hypothesis?',
        ].map(q => (
          <button
            key={q}
            onClick={() => { setPaperQuestion(q); }}
            className="text-[10px] bg-[#1a1f3a] hover:bg-purple-900/30 border border-[#2a3050] hover:border-purple-500/40 text-gray-400 hover:text-purple-300 px-2 py-1 rounded-full transition-all"
          >
            {q}
          </button>
        ))}
      </div>
    )}

    {paperQAResult && (
      <div className="bg-[#0a0e27] border border-purple-500/20 rounded-lg p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] text-purple-400 font-mono uppercase">
            {paperQAResult.source === 'full_text' ? '📄 From full text' : '📋 From abstract only'}
          </span>
          <button onClick={() => setPaperQAResult(null)} className="text-gray-600 hover:text-gray-400">
            <X className="w-3 h-3" />
          </button>
        </div>
        <AIResponseRenderer response={paperQAResult.structured} onFollowUp={(q) => { setPaperQuestion(q); handleAskPaper(q); }} />
        <CitationStrip citations={paperQAResult.citations} compact />
        {paperQAResult.follow_up_questions?.length > 0 && (
          <FollowUpChips questions={paperQAResult.follow_up_questions} onAsk={(q) => { setPaperQuestion(q); }} />
        )}
      </div>
    )}
  </div>
)}
```

State to add in PaperManagement.tsx:
```typescript
const [paperQuestion, setPaperQuestion] = useState('');
const [paperQAResult, setPaperQAResult] = useState<any>(null);
const [paperQALoading, setPaperQALoading] = useState(false);
const [pdfUploading, setPdfUploading] = useState(false);
const [pdfUploadProgress, setPdfUploadProgress] = useState<string | null>(null);
```

Reset paperQAResult and paperQuestion when selectedPaperDetails changes:
```typescript
useEffect(() => {
  if (selectedPaperDetails) {
    setPaperQuestion('');
    setPaperQAResult(null);
  }
}, [selectedPaperDetails?.id]);
```

`handlePdfUpload`:
```typescript
const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  if (!file || !selectedPaperDetails) return;
  setPdfUploading(true);
  setPdfUploadProgress('Extracting text from PDF...');
  try {
    const formData = new FormData();
    formData.append('pdf', file);
    const resp = await fetch(`/api/papers/${selectedPaperDetails.id}/upload-pdf`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: formData,
    });
    const data = await resp.json();
    if (data.success) {
      setPdfUploadProgress(`✓ ${data.page_count} pages extracted (${(data.char_count / 1000).toFixed(0)}k chars). Ready for Q&A!`);
      // Update local paper state
      onPapersUpdate(papers.map(p => p.id === selectedPaperDetails.id
        ? { ...p, pdf_full_text: data.preview, pdf_page_count: data.page_count } as any
        : p
      ));
      setTimeout(() => setPdfUploadProgress(null), 4000);
    } else {
      setPdfUploadProgress(`Error: ${data.error}`);
    }
  } catch {
    setPdfUploadProgress('Upload failed. Please try again.');
  } finally {
    setPdfUploading(false);
    e.target.value = '';
  }
};
```

`handleAskPaper(questionOverride?)`:
```typescript
const handleAskPaper = async (questionOverride?: string) => {
  const q = questionOverride || paperQuestion;
  if (!q.trim() || !selectedPaperDetails || paperQALoading) return;
  setPaperQALoading(true);
  setPaperQAResult(null);
  try {
    const resp = await fetch(`/api/papers/${selectedPaperDetails.id}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ question: q }),
    });
    const data = await resp.json();
    if (data.structured) {
      setPaperQAResult(data);
    }
  } catch (err) {
    console.error('[Paper Q&A]', err);
  } finally {
    setPaperQALoading(false);
  }
};
```

Imports to add to PaperManagement.tsx: `FileSearch, MessageSquare, Upload` from lucide-react. `AIResponseRenderer, FollowUpChips` (already imported if done per prompt 12).

---

## FEATURE 2 — PAPER DISCOVERY NETWORK (ResearchRabbit-killer)

**Why this matters:** Students don't know what they don't know. A force-directed graph of paper relationships — who cites who, which papers share themes, which cluster together — lets them discover the 3 papers that are most critical to their field with a glance.

### 2A. New endpoint (server.ts)

```typescript
// GET /api/papers/network — Build network graph of paper relationships
app.get('/api/papers/network', requireAuth, async (req: any, res) => {
  try {
    const { data: papers } = await supabaseAdmin
      .from('papers')
      .select('id, title, authors, year, abstract, user_notes')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .limit(40);

    if (!papers?.length || papers.length < 2) {
      return res.json({ nodes: [], edges: [], message: 'Add at least 2 papers to see the network' });
    }

    // Build semantic similarity edges using keyword overlap (free, no API needed)
    const nodes = papers.map((p, i) => ({
      id: p.id,
      label: p.title?.slice(0, 50) || 'Untitled',
      title: p.title,
      authors: p.authors,
      year: p.year,
      group: i % 6, // color group
      keywords: extractKeywords(p.abstract || p.title || ''),
    }));

    const edges: { source: string; target: string; weight: number; reason: string }[] = [];

    for (let i = 0; i < papers.length; i++) {
      for (let j = i + 1; j < papers.length; j++) {
        const a = papers[i];
        const b = papers[j];
        
        // Check for shared keywords/concepts
        const kwA = new Set(extractKeywords(a.abstract || a.title || ''));
        const kwB = new Set(extractKeywords(b.abstract || b.title || ''));
        const intersection = [...kwA].filter(k => kwB.has(k));
        const similarity = intersection.length / Math.max(kwA.size + kwB.size - intersection.length, 1);

        // Check for same first author
        const sameAuthor = a.authors && b.authors && 
          a.authors.split(',')[0].trim().toLowerCase() === b.authors.split(',')[0].trim().toLowerCase();

        // Check for same year cluster
        const sameEra = Math.abs((a.year || 0) - (b.year || 0)) <= 2;

        const weight = (similarity * 3) + (sameAuthor ? 2 : 0) + (sameEra ? 0.5 : 0);
        
        if (weight > 0.8 || sameAuthor) {
          const reasons = [];
          if (intersection.length > 0) reasons.push(`share themes: ${intersection.slice(0, 3).join(', ')}`);
          if (sameAuthor) reasons.push('same first author');
          
          edges.push({
            source: a.id,
            target: b.id,
            weight: Math.min(weight, 5),
            reason: reasons.join(' · '),
          });
        }
      }
    }

    res.json({ nodes, edges });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
```

Add helper function `extractKeywords` near the top of server.ts:
```typescript
function extractKeywords(text: string): string[] {
  const stopWords = new Set(['the', 'a', 'an', 'in', 'of', 'and', 'or', 'to', 'for', 'with', 'on', 'at', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'this', 'that', 'these', 'those', 'it', 'its', 'we', 'our', 'study', 'studies', 'using', 'used', 'results', 'data', 'analysis', 'showed', 'found', 'significant', 'effect']);
  return text
    .toLowerCase()
    .replace(/[^a-z\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 4 && !stopWords.has(w))
    .slice(0, 30);
}
```

### 2B. New component: PaperNetworkGraph.tsx

Create `/src/components/PaperNetworkGraph.tsx`:

```tsx
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Network, RefreshCw, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

interface NetworkNode {
  id: string;
  label: string;
  title: string;
  authors: string;
  year: number;
  group: number;
  keywords: string[];
}

interface NetworkEdge {
  source: string;
  target: string;
  weight: number;
  reason: string;
}

interface PaperNetworkGraphProps {
  accessToken: string;
  onSelectPaper?: (paperId: string) => void;
}

const NODE_COLORS = ['#00C2A8', '#7C3AED', '#EA580C', '#0EA5E9', '#D97706', '#10B981'];

export default function PaperNetworkGraph({ accessToken, onSelectPaper }: PaperNetworkGraphProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [nodes, setNodes] = useState<NetworkNode[]>([]);
  const [edges, setEdges] = useState<NetworkEdge[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoveredNode, setHoveredNode] = useState<NetworkNode | null>(null);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number; vx: number; vy: number }>>({});
  const animFrameRef = useRef<number>(0);
  const isDragging = useRef<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const fetchNetwork = async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/papers/network', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await resp.json();
      if (data.message) { setMessage(data.message); setNodes([]); setEdges([]); return; }
      setNodes(data.nodes || []);
      setEdges(data.edges || []);
      setMessage(null);
      // Initialize positions in a circle
      const canvas = canvasRef.current;
      const W = canvas?.width || 600;
      const H = canvas?.height || 400;
      const newPos: typeof positions = {};
      data.nodes.forEach((n: NetworkNode, i: number) => {
        const angle = (i / data.nodes.length) * 2 * Math.PI;
        const r = Math.min(W, H) * 0.3;
        newPos[n.id] = { x: W / 2 + r * Math.cos(angle), y: H / 2 + r * Math.sin(angle), vx: 0, vy: 0 };
      });
      setPositions(newPos);
    } catch (err: any) {
      setError('Failed to load paper network');
    } finally {
      setLoading(false);
    }
  };

  // Force-directed simulation on canvas
  useEffect(() => {
    if (nodes.length < 2 || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let pos = { ...positions };

    const simulate = () => {
      const W = canvas.width;
      const H = canvas.height;

      // Apply forces
      nodes.forEach(n => {
        if (!pos[n.id]) return;
        let fx = 0, fy = 0;

        // Repulsion between all nodes
        nodes.forEach(m => {
          if (m.id === n.id || !pos[m.id]) return;
          const dx = pos[n.id].x - pos[m.id].x;
          const dy = pos[n.id].y - pos[m.id].y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const force = 3000 / (dist * dist);
          fx += (dx / dist) * force;
          fy += (dy / dist) * force;
        });

        // Attraction along edges
        edges.forEach(e => {
          const other = e.source === n.id ? e.target : e.source === n.id ? e.target : null;
          const isEdge = e.source === n.id || e.target === n.id;
          if (!isEdge) return;
          const otherId = e.source === n.id ? e.target : e.source;
          if (!pos[otherId]) return;
          const dx = pos[otherId].x - pos[n.id].x;
          const dy = pos[otherId].y - pos[n.id].y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const idealDist = 120 / e.weight;
          const force = (dist - idealDist) * 0.005;
          fx += (dx / dist) * force;
          fy += (dy / dist) * force;
        });

        // Center pull
        fx += (W / 2 - pos[n.id].x) * 0.001;
        fy += (H / 2 - pos[n.id].y) * 0.001;

        pos[n.id].vx = (pos[n.id].vx + fx) * 0.85;
        pos[n.id].vy = (pos[n.id].vy + fy) * 0.85;
        pos[n.id].x = Math.max(40, Math.min(W - 40, pos[n.id].x + pos[n.id].vx));
        pos[n.id].y = Math.max(40, Math.min(H - 40, pos[n.id].y + pos[n.id].vy));
      });

      // Draw
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#0a0e27';
      ctx.fillRect(0, 0, W, H);

      // Draw edges
      edges.forEach(e => {
        if (!pos[e.source] || !pos[e.target]) return;
        ctx.beginPath();
        ctx.moveTo(pos[e.source].x, pos[e.source].y);
        ctx.lineTo(pos[e.target].x, pos[e.target].y);
        ctx.strokeStyle = `rgba(0, 194, 168, ${Math.min(e.weight / 5, 0.6)})`;
        ctx.lineWidth = Math.max(0.5, e.weight * 0.4);
        ctx.stroke();
      });

      // Draw nodes
      nodes.forEach(n => {
        if (!pos[n.id]) return;
        const { x, y } = pos[n.id];
        const color = NODE_COLORS[n.group % NODE_COLORS.length];
        const isHovered = hoveredNode?.id === n.id;

        // Glow on hover
        if (isHovered) {
          ctx.shadowColor = color;
          ctx.shadowBlur = 15;
        }
        
        ctx.beginPath();
        ctx.arc(x, y, isHovered ? 12 : 8, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.shadowBlur = 0;

        // Label
        ctx.fillStyle = isHovered ? '#ffffff' : 'rgba(255,255,255,0.7)';
        ctx.font = isHovered ? 'bold 10px monospace' : '9px monospace';
        ctx.textAlign = 'center';
        const label = n.label.length > 25 ? n.label.slice(0, 25) + '…' : n.label;
        ctx.fillText(label, x, y + 20);
      });

      setPositions({ ...pos });
      animFrameRef.current = requestAnimationFrame(simulate);
    };

    animFrameRef.current = requestAnimationFrame(simulate);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [nodes, edges, hoveredNode]);

  // Mouse events for hover and click
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const scaleX = (canvasRef.current?.width || 600) / rect.width;
    const scaleY = (canvasRef.current?.height || 400) / rect.height;
    const hovered = nodes.find(n => {
      const p = positions[n.id];
      if (!p) return false;
      return Math.sqrt((p.x * scaleX - x * scaleX) ** 2 + (p.y * scaleY - y * scaleY) ** 2) < 12;
    });
    setHoveredNode(hovered || null);
    if (canvasRef.current) canvasRef.current.style.cursor = hovered ? 'pointer' : 'default';
  }, [nodes, positions]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (hoveredNode) onSelectPaper?.(hoveredNode.id);
  }, [hoveredNode, onSelectPaper]);

  useEffect(() => { fetchNetwork(); }, []);

  return (
    <div className="relative bg-[#0a0e27] border border-[#2a3050] rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-[#2a3050]">
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-[#00C2A8]" />
          <span className="text-xs font-bold text-white uppercase tracking-wider">Paper Network</span>
          <span className="text-[10px] text-gray-500 font-mono">{nodes.length} papers · {edges.length} connections</span>
        </div>
        <button onClick={fetchNetwork} className="text-gray-400 hover:text-[#00C2A8] transition-colors">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {message ? (
        <div className="flex items-center justify-center h-48 text-xs text-gray-500">{message}</div>
      ) : loading ? (
        <div className="flex items-center justify-center h-48 text-xs text-gray-500 animate-pulse">Building network...</div>
      ) : (
        <div className="relative">
          <canvas
            ref={canvasRef}
            width={700}
            height={380}
            className="w-full"
            onMouseMove={handleMouseMove}
            onClick={handleClick}
          />
          {hoveredNode && (
            <div className="absolute top-2 left-2 bg-[#1a1f3a] border border-[#2a3050] rounded-lg p-2.5 max-w-[220px] pointer-events-none">
              <p className="text-xs font-bold text-white line-clamp-2">{hoveredNode.title}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">{hoveredNode.authors?.split(',')[0]} et al. · {hoveredNode.year}</p>
              {hoveredNode.keywords?.length > 0 && (
                <p className="text-[10px] text-[#00C2A8] mt-1">{hoveredNode.keywords.slice(0, 5).join(', ')}</p>
              )}
              <p className="text-[10px] text-gray-500 mt-1">Click to view paper →</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
```

### 2C. Wire into PaperManagement.tsx

Add a "Network" view toggle at the top of PaperManagement (next to the existing view toggle if one exists, or as a new tab):

```tsx
// Import the component
import PaperNetworkGraph from './PaperNetworkGraph';

// State
const [paperView, setPaperView] = useState<'list' | 'network'>('list');

// Tab buttons above the paper table:
<div className="flex gap-1 mb-3">
  {(['list', 'network'] as const).map(v => (
    <button key={v} onClick={() => setPaperView(v)}
      className={`text-[10px] px-3 py-1.5 rounded font-mono uppercase tracking-wider transition-colors ${
        paperView === v ? 'bg-[#00C2A8] text-black' : 'bg-[#1a1f3a] text-gray-400 hover:text-white'
      }`}>
      {v === 'list' ? '☰ List' : '◎ Network'}
    </button>
  ))}
</div>

{paperView === 'network' && (
  <PaperNetworkGraph
    accessToken={accessToken}
    onSelectPaper={(id) => {
      const p = papers.find(p => p.id === id);
      if (p) { setSelectedPaperDetails(p); setRelatedPapers(null); setPaperView('list'); }
    }}
  />
)}
```

---

## FEATURE 3 — SPACED REPETITION PAPER REVIEW (Readwise-killer)

**Why this is critical:** Students read papers but forget 80% within 24 hours (Ebbinghaus forgetting curve). Spaced repetition is literally the most evidence-backed learning technique in cognitive science — see Cepeda et al. (2008) [PMID:18665741] showing spaced practice produces significantly better long-term retention than massed practice. This turns Quanticle into a learning tool, not just a research tool.

### 3A. Database migration

```sql
create table if not exists paper_review_cards (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  paper_id uuid references papers(id) on delete cascade not null,
  question text not null,
  answer text not null,
  ease_factor float default 2.5,      -- SM-2 algorithm
  interval_days integer default 1,
  repetitions integer default 0,
  due_date date default current_date,
  last_reviewed_at timestamptz,
  created_at timestamptz default now(),
  unique(user_id, paper_id, question)
);
create index if not exists paper_review_cards_due_idx on paper_review_cards(user_id, due_date);
```

### 3B. Endpoints (server.ts)

```typescript
// POST /api/papers/:id/generate-cards — AI generates 3 review cards for a paper
app.post('/api/papers/:id/generate-cards', requireAuth, async (req: any, res) => {
  try {
    const { data: paper } = await supabaseAdmin
      .from('papers')
      .select('id, title, authors, year, abstract, pdf_full_text, user_notes')
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .single();

    if (!paper) return res.status(404).json({ error: 'Paper not found' });

    const textSource = paper.pdf_full_text?.slice(0, 3000) || paper.abstract || paper.title;
    const userPrompt = `Generate 5 spaced repetition flashcard Q&A pairs for this paper.
Focus on: main finding, study design, sample size/scope, key limitation, and one surprising or counterintuitive finding.
Keep questions concise. Answers should be 1-3 sentences — factual, specific, and direct.

Paper: "${paper.title}" (${paper.year})
${paper.user_notes ? `Student notes: ${paper.user_notes}` : ''}

Text:
${textSource}

Return ONLY a JSON array:
[{ "question": "string", "answer": "string" }, ...]`;

    const result = await callAI(userPrompt, 'Return ONLY a JSON array of question/answer objects. No markdown, no explanation.', 'review-cards') as string;
    
    let cards: { question: string; answer: string }[] = [];
    try {
      const match = result.match(/\[[\s\S]*\]/);
      if (match) cards = JSON.parse(match[0]).slice(0, 5);
    } catch { return res.status(500).json({ error: 'Failed to generate cards' }); }

    // Insert cards (skip duplicates via ON CONFLICT DO NOTHING)
    const inserts = cards.map(c => ({
      user_id: req.user.id,
      paper_id: req.params.id,
      question: c.question,
      answer: c.answer,
      due_date: new Date().toISOString().split('T')[0],
    }));

    await supabaseAdmin.from('paper_review_cards').upsert(inserts, { onConflict: 'user_id,paper_id,question', ignoreDuplicates: true });

    res.json({ success: true, cards_generated: cards.length, cards });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/review/due — Get today's due review cards
app.get('/api/review/due', requireAuth, async (req: any, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { data: cards } = await supabaseAdmin
      .from('paper_review_cards')
      .select(`*, papers!paper_review_cards_paper_id_fkey(title, authors, year, journal)`)
      .eq('user_id', req.user.id)
      .lte('due_date', today)
      .order('due_date', { ascending: true })
      .limit(20);

    const total = await supabaseAdmin
      .from('paper_review_cards')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', req.user.id);

    res.json({ cards: cards || [], total_cards: total.count || 0, due_today: cards?.length || 0 });
  } catch (err: any) {
    res.json({ cards: [], total_cards: 0, due_today: 0 });
  }
});

// POST /api/review/:cardId/grade — SM-2 algorithm grade (0-5)
app.post('/api/review/:cardId/grade', requireAuth, async (req: any, res) => {
  try {
    const { grade } = req.body; // 0=blackout, 1=wrong, 2=hard, 3=ok, 4=good, 5=perfect
    if (typeof grade !== 'number' || grade < 0 || grade > 5) {
      return res.status(400).json({ error: 'grade must be 0-5' });
    }

    const { data: card } = await supabaseAdmin
      .from('paper_review_cards')
      .select('*')
      .eq('id', req.params.cardId)
      .eq('user_id', req.user.id)
      .single();

    if (!card) return res.status(404).json({ error: 'Card not found' });

    // SM-2 algorithm
    let { ease_factor, interval_days, repetitions } = card;
    
    if (grade < 3) {
      // Failed — reset
      repetitions = 0;
      interval_days = 1;
    } else {
      if (repetitions === 0) interval_days = 1;
      else if (repetitions === 1) interval_days = 6;
      else interval_days = Math.round(interval_days * ease_factor);
      repetitions += 1;
    }
    
    // Update ease factor
    ease_factor = Math.max(1.3, ease_factor + 0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02));
    
    const nextDue = new Date();
    nextDue.setDate(nextDue.getDate() + interval_days);

    await supabaseAdmin.from('paper_review_cards').update({
      ease_factor,
      interval_days,
      repetitions,
      due_date: nextDue.toISOString().split('T')[0],
      last_reviewed_at: new Date().toISOString(),
    }).eq('id', req.params.cardId);

    if (grade >= 3) awardXP(req.user.id, 'review_card').catch(console.warn);

    res.json({ success: true, next_due_in_days: interval_days, ease_factor });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
```

Add to XP_TABLE: `review_card: 3`

### 3C. New component: PaperReview.tsx

New tab in the app called "Daily Review" (add to App.tsx sidebar under LEARN group). Create `/src/components/PaperReview.tsx`:

```tsx
import React, { useState, useEffect } from 'react';
import { BookOpen, CheckCircle, XCircle, RotateCcw, Star, Brain, Trophy, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { fetchWithErrorHandling } from '../utils/fetchWithErrorHandling';

// Render the full review UI:
// 1. Loading state → show "X cards due today"
// 2. Card front: show paper title + question, "Show Answer" button
// 3. Card back: show answer + 4 grade buttons (Forgot / Hard / Good / Perfect)
// 4. After all cards: completion screen with XP earned + streak
// 5. Empty state: "All caught up! Your next review is in X days."

export default function PaperReview() {
  const { accessToken } = useAuth();
  const [cards, setCards] = useState<any[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [grading, setGrading] = useState(false);
  const [dueCount, setDueCount] = useState(0);
  const [totalCards, setTotalCards] = useState(0);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [sessionDone, setSessionDone] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [xpEarned, setXpEarned] = useState(0);

  useEffect(() => {
    const loadCards = async () => {
      setLoading(true);
      try {
        const result = await fetchWithErrorHandling<{ cards: any[]; total_cards: number; due_today: number }>('/api/review/due', { method: 'GET' }, accessToken);
        if (result.success) {
          setCards(result.data.cards || []);
          setDueCount(result.data.due_today);
          setTotalCards(result.data.total_cards);
        }
      } finally {
        setLoading(false);
      }
    };
    loadCards();
  }, [accessToken]);

  const currentCard = cards[currentIndex];

  const handleGrade = async (grade: number) => {
    if (!currentCard || grading) return;
    setGrading(true);
    try {
      await fetchWithErrorHandling(`/api/review/${currentCard.id}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grade }),
      }, accessToken);

      if (grade >= 3) { setSessionCorrect(c => c + 1); setXpEarned(x => x + 3); }
      setSessionDone(d => d + 1);

      if (currentIndex + 1 >= cards.length) {
        setCompleted(true);
      } else {
        setCurrentIndex(i => i + 1);
        setShowAnswer(false);
      }
    } finally {
      setGrading(false);
    }
  };

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-64 gap-3 text-gray-500">
      <Loader2 className="w-6 h-6 animate-spin" />
      <p className="text-sm">Loading your review cards...</p>
    </div>
  );

  if (completed || cards.length === 0) return (
    <div className="flex flex-col items-center justify-center gap-4 py-16 text-center px-4">
      {cards.length === 0 ? (
        <>
          <div className="text-5xl">🎉</div>
          <h2 className="text-lg font-bold text-white">All caught up!</h2>
          <p className="text-sm text-gray-400 max-w-md">
            {totalCards === 0
              ? 'Add papers to your library and click "Generate Review Cards" on any paper to start learning.'
              : `No cards due today. Your next review is scheduled for tomorrow. You have ${totalCards} cards in total.`}
          </p>
          {totalCards > 0 && (
            <div className="flex items-center gap-2 text-[#00C2A8] text-sm font-mono">
              <Brain className="w-4 h-4" /> {totalCards} cards in your deck
            </div>
          )}
        </>
      ) : (
        <>
          <div className="text-5xl">🏆</div>
          <h2 className="text-lg font-bold text-white">Session Complete!</h2>
          <p className="text-sm text-gray-400">You reviewed {sessionDone} cards</p>
          <div className="flex gap-4 mt-2">
            <div className="bg-emerald-900/30 border border-emerald-700/30 rounded-lg px-4 py-3 text-center">
              <p className="text-2xl font-bold text-emerald-400">{sessionCorrect}</p>
              <p className="text-[10px] text-emerald-600 uppercase">Correct</p>
            </div>
            <div className="bg-[#00C2A8]/10 border border-[#00C2A8]/20 rounded-lg px-4 py-3 text-center">
              <p className="text-2xl font-bold text-[#00C2A8]">+{xpEarned}</p>
              <p className="text-[10px] text-[#00C2A8]/60 uppercase">XP Earned</p>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="max-w-xl mx-auto px-4 py-8">
      {/* Progress bar */}
      <div className="flex items-center justify-between mb-2 text-[11px] text-gray-500 font-mono">
        <span>Card {currentIndex + 1} of {cards.length}</span>
        <span>{sessionCorrect} correct</span>
      </div>
      <div className="h-1.5 bg-[#1a1f3a] rounded-full mb-6">
        <div
          className="h-full bg-[#00C2A8] rounded-full transition-all duration-500"
          style={{ width: `${(currentIndex / cards.length) * 100}%` }}
        />
      </div>

      {/* Card */}
      <div className="bg-[#0f1629] border border-[#2a3050] rounded-2xl p-6 shadow-xl min-h-[280px] flex flex-col">
        {/* Paper attribution */}
        <div className="flex items-center gap-1.5 mb-4">
          <BookOpen className="w-3.5 h-3.5 text-[#00C2A8]" />
          <span className="text-[10px] text-[#00C2A8] font-mono line-clamp-1">
            {currentCard.papers?.title || 'Paper Review'}
          </span>
          {currentCard.papers?.year && (
            <span className="text-[10px] text-gray-600">· {currentCard.papers.year}</span>
          )}
        </div>

        {/* Question */}
        <div className="flex-1">
          <p className="text-xs text-gray-400 font-mono uppercase tracking-wider mb-2">Question</p>
          <p className="text-base font-medium text-white leading-relaxed">{currentCard.question}</p>
        </div>

        {/* Answer (revealed) */}
        {showAnswer && (
          <div className="mt-4 pt-4 border-t border-[#2a3050]">
            <p className="text-xs text-gray-400 font-mono uppercase tracking-wider mb-2">Answer</p>
            <p className="text-sm text-gray-200 leading-relaxed">{currentCard.answer}</p>
          </div>
        )}
      </div>

      {/* Buttons */}
      {!showAnswer ? (
        <button
          onClick={() => setShowAnswer(true)}
          className="w-full mt-4 py-3 bg-[#00C2A8] hover:bg-[#00a896] text-black font-bold rounded-xl text-sm transition-colors"
        >
          Show Answer
        </button>
      ) : (
        <div className="mt-4 grid grid-cols-4 gap-2">
          {[
            { grade: 0, label: 'Forgot', color: 'bg-red-900/40 hover:bg-red-900/60 border-red-700/30 text-red-400', emoji: '❌' },
            { grade: 2, label: 'Hard', color: 'bg-amber-900/40 hover:bg-amber-900/60 border-amber-700/30 text-amber-400', emoji: '😓' },
            { grade: 4, label: 'Good', color: 'bg-blue-900/40 hover:bg-blue-900/60 border-blue-700/30 text-blue-300', emoji: '✓' },
            { grade: 5, label: 'Perfect', color: 'bg-emerald-900/40 hover:bg-emerald-900/60 border-emerald-700/30 text-emerald-400', emoji: '⭐' },
          ].map(({ grade, label, color, emoji }) => (
            <button
              key={grade}
              onClick={() => handleGrade(grade)}
              disabled={grading}
              className={`flex flex-col items-center py-3 px-2 rounded-xl border text-xs font-bold transition-all disabled:opacity-50 ${color}`}
            >
              <span className="text-lg mb-0.5">{emoji}</span>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
```

### 3D. Wire into App.tsx

Add `'review'` to the activeTab union type. Add to sidebar under LEARN group:
```typescript
{ tab: 'review', label: 'Daily Review', icon: <Brain className="w-4 h-4" />, hoverBg: '' }
```

Add import and render:
```tsx
import PaperReview from './components/PaperReview';
// In tab rendering:
{activeTab === 'review' && <PaperReview />}
```

Add "Generate Review Cards" button to PaperManagement paper detail panel:
```tsx
<button
  onClick={handleGenerateReviewCards}
  disabled={generatingCards}
  className="text-[11px] bg-[#1a1f3a] border border-[#2a3050] hover:border-amber-400/40 text-gray-400 hover:text-amber-300 px-2 py-1 rounded transition-colors flex items-center gap-1"
>
  {generatingCards ? <Loader2 className="w-3 h-3 animate-spin" /> : <Brain className="w-3 h-3" />}
  Generate Review Cards
</button>
```

`handleGenerateReviewCards` calls `POST /api/papers/:id/generate-cards`. Add state: `const [generatingCards, setGeneratingCards] = useState(false)`.

Show a badge on the sidebar "Daily Review" nav item with the due card count (fetch from `/api/review/due` in App.tsx once on load, store in state).

---

## FEATURE 4 — PREPRINT ALERTING SYSTEM (bioRxiv monitoring)

**Why this matters:** The biggest competitive advantage in science is knowing about papers BEFORE everyone else. bioRxiv posts new biology preprints daily — this feature monitors relevant categories for the student's research topic and delivers a "New Papers" digest.

### 4A. Database migration

```sql
create table if not exists preprint_alerts (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  topic text not null,
  category text default 'all',
  last_checked_at timestamptz default now(),
  created_at timestamptz default now(),
  unique(user_id, topic)
);

create table if not exists preprint_results (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  doi text not null,
  title text,
  authors text,
  abstract text,
  category text,
  posted_date date,
  biorxiv_url text,
  relevance_score float default 0,
  seen boolean default false,
  created_at timestamptz default now(),
  unique(user_id, doi)
);
```

### 4B. Endpoints (server.ts)

```typescript
// POST /api/alerts/preprints/set — Set a preprint alert topic
app.post('/api/alerts/preprints/set', requireAuth, async (req: any, res) => {
  try {
    const { topic, category } = req.body;
    if (!topic?.trim()) return res.status(400).json({ error: 'topic required' });
    
    await supabaseAdmin.from('preprint_alerts').upsert({
      user_id: req.user.id,
      topic: topic.trim(),
      category: category || 'all',
      last_checked_at: new Date().toISOString(),
    }, { onConflict: 'user_id,topic' });
    
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/alerts/preprints/new — Fetch new preprints matching user's topic
app.get('/api/alerts/preprints/new', requireAuth, async (req: any, res) => {
  try {
    // Get user's alert topic (use their research topic from profile if no explicit alert)
    const { data: alert } = await supabaseAdmin
      .from('preprint_alerts')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('onboarding_json')
      .eq('id', req.user.id)
      .single();

    const topic = alert?.topic || profile?.onboarding_json?.topic;
    if (!topic) return res.json({ preprints: [], unseen_count: 0, topic: null });

    // Check bioRxiv API for recent preprints (last 14 days)
    const today = new Date();
    const twoWeeksAgo = new Date(today.getTime() - 14 * 24 * 60 * 60 * 1000);
    const dateFrom = twoWeeksAgo.toISOString().split('T')[0];
    const dateTo = today.toISOString().split('T')[0];
    
    // bioRxiv pings by date range + category — we use 'all' and filter by keyword
    const biorxivUrl = `https://api.biorxiv.org/details/biorxiv/${dateFrom}/${dateTo}/0/json`;
    
    let newPreprints: any[] = [];
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const resp = await fetch(biorxivUrl, { signal: controller.signal });
      clearTimeout(timeout);
      
      if (resp.ok) {
        const data = await resp.json() as any;
        const papers = data.collection || [];
        
        // Filter by topic keyword match in title + abstract
        const topicWords = topic.toLowerCase().split(/\s+/).filter((w: string) => w.length > 3);
        newPreprints = papers
          .filter((p: any) => {
            const text = `${p.title} ${p.abstract}`.toLowerCase();
            return topicWords.some((w: string) => text.includes(w));
          })
          .slice(0, 15)
          .map((p: any) => ({
            doi: p.doi,
            title: p.title,
            authors: p.authors,
            abstract: p.abstract?.slice(0, 500),
            category: p.category,
            posted_date: p.date,
            biorxiv_url: `https://www.biorxiv.org/content/${p.doi}`,
            relevance_score: topicWords.filter((w: string) => `${p.title} ${p.abstract}`.toLowerCase().includes(w)).length,
          }));
        
        // Upsert preprints to DB (skip existing)
        if (newPreprints.length > 0) {
          await supabaseAdmin.from('preprint_results').upsert(
            newPreprints.map(p => ({ ...p, user_id: req.user.id })),
            { onConflict: 'user_id,doi', ignoreDuplicates: true }
          );
        }
      }
    } catch (fetchErr) {
      console.warn('[Preprints] bioRxiv fetch failed:', fetchErr);
    }

    // Get unseen count from DB
    const { count: unseenCount } = await supabaseAdmin
      .from('preprint_results')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', req.user.id)
      .eq('seen', false);

    // Return recent preprints sorted by relevance
    const { data: storedPreprints } = await supabaseAdmin
      .from('preprint_results')
      .select('*')
      .eq('user_id', req.user.id)
      .order('relevance_score', { ascending: false })
      .order('posted_date', { ascending: false })
      .limit(15);

    res.json({ preprints: storedPreprints || [], unseen_count: unseenCount || 0, topic });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/alerts/preprints/mark-seen — Mark preprints as seen
app.post('/api/alerts/preprints/mark-seen', requireAuth, async (req: any, res) => {
  try {
    await supabaseAdmin.from('preprint_results').update({ seen: true }).eq('user_id', req.user.id).eq('seen', false);
    res.json({ success: true });
  } catch { res.json({ success: false }); }
});
```

### 4C. PreprintAlerts panel in DashboardHome.tsx

Add a "New Preprints" card to the dashboard (below the briefing card):

```tsx
// State
const [preprints, setPreprints] = useState<any[]>([]);
const [preprintsTopic, setPreprintsTopic] = useState<string | null>(null);
const [unseenCount, setUnseenCount] = useState(0);
const [preprintsLoading, setPreprintsLoading] = useState(false);

// Fetch on mount (lazy — only when user scrolls to it or after briefing loads)
const fetchPreprints = async () => {
  setPreprintsLoading(true);
  try {
    const result = await fetchWithErrorHandling<{ preprints: any[]; unseen_count: number; topic: string }>('/api/alerts/preprints/new', { method: 'GET' }, accessToken);
    if (result.success) {
      setPreprints(result.data.preprints || []);
      setUnseenCount(result.data.unseen_count);
      setPreprintsTopic(result.data.topic);
    }
  } finally { setPreprintsLoading(false); }
};

// Render the preprints panel:
<div className="bg-[#0a0e27] border border-[#2a3050] rounded-xl overflow-hidden">
  <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a3050]">
    <div className="flex items-center gap-2">
      <Rss className="w-4 h-4 text-amber-400" />
      <span className="text-xs font-bold text-white uppercase tracking-wider">New Preprints</span>
      {unseenCount > 0 && (
        <span className="bg-amber-500 text-black text-[9px] font-bold px-1.5 py-0.5 rounded-full">{unseenCount} new</span>
      )}
      {preprintsTopic && (
        <span className="text-[10px] text-gray-500 font-mono">monitoring: "{preprintsTopic}"</span>
      )}
    </div>
    <button onClick={fetchPreprints} className="text-[10px] text-gray-500 hover:text-[#00C2A8] transition-colors font-mono">
      {preprintsLoading ? 'Checking...' : 'Refresh'}
    </button>
  </div>

  {preprints.length === 0 && !preprintsLoading ? (
    <div className="px-4 py-6 text-center">
      <p className="text-xs text-gray-500 mb-2">No preprints loaded yet.</p>
      <button onClick={fetchPreprints} className="text-[11px] text-[#00C2A8] hover:underline">
        Check bioRxiv now →
      </button>
    </div>
  ) : (
    <div className="divide-y divide-[#1a1f3a]">
      {preprints.map(p => (
        <div key={p.doi} className={`px-4 py-3 hover:bg-[#1a1f3a]/50 transition-colors ${!p.seen ? 'border-l-2 border-amber-500/40' : ''}`}>
          <a href={p.biorxiv_url} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-white hover:text-[#00C2A8] line-clamp-2 transition-colors">
            {p.title}
          </a>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[10px] text-gray-500">{p.authors?.split(',')[0]} et al.</span>
            <span className="text-[10px] text-gray-600">·</span>
            <span className="text-[10px] text-gray-500">{p.posted_date}</span>
            {p.relevance_score > 3 && (
              <span className="text-[9px] bg-[#00C2A8]/10 text-[#00C2A8] border border-[#00C2A8]/20 px-1.5 py-0.5 rounded font-mono">HIGH MATCH</span>
            )}
          </div>
        </div>
      ))}
    </div>
  )}
</div>
```

Import `Rss` from lucide-react.

---

## FEATURE 5 — ACHIEVEMENT BADGE WALL (Duolingo-killer UX)

**Why this matters:** Achievements are already in the database but NEVER SHOWN to the user. This is a massive wasted opportunity. Duolingo's research shows visible achievement displays increase retention 30%+ — they make the invisible visible. Every student who sees their badge wall wants to fill the empty slots.

### 5A. Expand ACHIEVEMENT_META in server.ts

Add 15 more achievements to make the wall feel rich:

```typescript
const ACHIEVEMENT_META: Record<string, { icon: string; name: string; desc: string; xp: number }> = {
  // Existing (add xp field):
  first_paper:         { icon: '📄', name: 'First Paper', desc: 'Added your first paper to the library', xp: 10 },
  five_papers:         { icon: '📚', name: 'Growing Library', desc: 'Collected 5 papers', xp: 25 },
  first_protocol:      { icon: '🧪', name: 'Protocol Master', desc: 'Generated your first protocol', xp: 20 },
  first_lesson:        { icon: '🎓', name: 'Eager Learner', desc: 'Completed your first Learn This lesson', xp: 15 },
  deep_researcher:     { icon: '🔭', name: 'Deep Diver', desc: 'Ran deep research 3 times', xp: 50 },
  peer_reviewer:       { icon: '🔍', name: 'Peer Reviewer', desc: 'Simulated peer review on a paper', xp: 30 },
  memory_builder:      { icon: '🧠', name: 'Memory Builder', desc: 'Saved 10 research insights', xp: 40 },
  autopilot:           { icon: '🚀', name: 'On Autopilot', desc: 'Ran Research Autopilot synthesis', xp: 50 },
  literature_surveyor: { icon: '🗺️', name: 'Literature Surveyor', desc: 'Completed a full literature review', xp: 40 },
  ten_logs:            { icon: '📓', name: 'Lab Veteran', desc: 'Wrote 10 experiment log entries', xp: 50 },
  // NEW:
  first_review:        { icon: '🃏', name: 'Flash Scholar', desc: 'Completed your first spaced repetition session', xp: 15 },
  review_streak_7:     { icon: '🔥', name: 'Review Streak', desc: 'Reviewed cards 7 days in a row', xp: 75 },
  pdf_reader:          { icon: '📑', name: 'PDF Archaeologist', desc: 'Uploaded a PDF for full-text analysis', xp: 20 },
  paper_questioner:    { icon: '❓', name: 'Deep Reader', desc: 'Asked 10 questions about papers', xp: 35 },
  hypothesis_supporter:{ icon: '✅', name: 'Hypothesis Confirmed', desc: 'Got a "Supporting" verdict on your hypothesis', xp: 60 },
  first_manuscript:    { icon: '✍️', name: 'Published (Almost)', desc: 'Generated your first manuscript draft', xp: 100 },
  twenty_papers:       { icon: '🏛️', name: 'Reference Hall', desc: 'Built a library of 20 papers', xp: 75 },
  network_explorer:    { icon: '🕸️', name: 'Network Explorer', desc: 'Viewed the paper network visualization', xp: 10 },
  preprint_watcher:    { icon: '📡', name: 'Preprint Watcher', desc: 'Checked bioRxiv preprints', xp: 10 },
  streak_30:           { icon: '💎', name: 'Diamond Streak', desc: 'Maintained a 30-day research streak', xp: 200 },
  onboarding_complete: { icon: '🎯', name: 'Mission Briefed', desc: 'Completed the research setup quiz', xp: 50 },
};
```

Update all achievement checks to also include new ones. Add to `ACHIEVEMENT_CATALOG`:
```typescript
first_review:         { trigger: 'review_card', check: async (uid) => (await supabaseAdmin.from('paper_review_cards').select('*', { count: 'exact', head: true }).eq('user_id', uid).not('last_reviewed_at', 'is', null)).count! >= 1 },
pdf_reader:           { trigger: 'pdf_uploaded', check: async (uid) => (await supabaseAdmin.from('papers').select('*', { count: 'exact', head: true }).eq('user_id', uid).not('pdf_full_text', 'is', null)).count! >= 1 },
twenty_papers:        { trigger: 'paper_added', check: async (uid) => (await supabaseAdmin.from('papers').select('*', { count: 'exact', head: true }).eq('user_id', uid)).count! >= 20 },
first_manuscript:     { trigger: 'manuscript_generated', check: async () => true },
network_explorer:     { trigger: 'network_viewed', check: async () => true },
preprint_watcher:     { trigger: 'preprint_checked', check: async () => true },
onboarding_complete:  { trigger: 'onboarding_complete', check: async () => true },
```

Fire triggers in appropriate endpoints.

### 5B. New component: AchievementWall.tsx

New tab in sidebar under PROFILE group called "Achievements":

```tsx
// Show ALL achievements in a grid — unlocked ones glow, locked ones are gray with a lock icon
// Sort: unlocked first (sorted by unlock date desc), then locked alphabetically
// Each card: big emoji, name, description, XP value, "Unlocked on [date]" or "🔒 Locked"
// Header: "X / Y Achievements · Z XP from achievements"

export default function AchievementWall() {
  const { accessToken } = useAuth();
  const [achievements, setAchievements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalXp, setTotalXp] = useState(0);

  useEffect(() => {
    const load = async () => {
      const result = await fetchWithErrorHandling<any[]>('/api/achievements', { method: 'GET' }, accessToken);
      if (result.success) {
        const all = result.data;
        setAchievements(all);
        setTotalXp(all.filter((a: any) => a.unlocked).reduce((sum: number, a: any) => sum + (a.xp || 0), 0));
      }
      setLoading(false);
    };
    load();
  }, []);

  const unlocked = achievements.filter(a => a.unlocked).sort((a, b) => new Date(b.unlocked_at).getTime() - new Date(a.unlocked_at).getTime());
  const locked = achievements.filter(a => !a.unlocked);

  return (
    <div className="p-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Trophy className="w-6 h-6 text-amber-400" />
        <div>
          <h1 className="text-lg font-bold text-white">Achievements</h1>
          <p className="text-xs text-gray-500">{unlocked.length} of {achievements.length} unlocked · {totalXp} XP earned</p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-2 bg-[#1a1f3a] rounded-full mb-6">
        <div
          className="h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-full transition-all"
          style={{ width: `${achievements.length > 0 ? (unlocked.length / achievements.length) * 100 : 0}%` }}
        />
      </div>

      {/* Unlocked section */}
      {unlocked.length > 0 && (
        <div className="mb-8">
          <p className="text-[10px] font-mono text-amber-400 uppercase tracking-widest mb-3">Unlocked</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {unlocked.map(a => (
              <div key={a.achievement_id} className="bg-[#1a1f3a] border border-amber-500/20 rounded-xl p-3 text-center hover:border-amber-400/40 transition-colors relative">
                <div className="text-3xl mb-2">{a.icon}</div>
                <p className="text-xs font-bold text-white">{a.name}</p>
                <p className="text-[10px] text-gray-500 mt-0.5 line-clamp-2">{a.desc}</p>
                <p className="text-[9px] text-amber-400 font-mono mt-1.5">+{a.xp || 0} XP</p>
                {a.unlocked_at && (
                  <p className="text-[9px] text-gray-600 mt-0.5">{new Date(a.unlocked_at).toLocaleDateString()}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Locked section */}
      {locked.length > 0 && (
        <div>
          <p className="text-[10px] font-mono text-gray-600 uppercase tracking-widest mb-3">Locked</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {locked.map(a => (
              <div key={a.achievement_id} className="bg-[#0a0e27] border border-[#2a3050] rounded-xl p-3 text-center opacity-60">
                <div className="text-3xl mb-2 grayscale">{a.icon}</div>
                <p className="text-xs font-bold text-gray-500">{a.name}</p>
                <p className="text-[10px] text-gray-600 mt-0.5 line-clamp-2">{a.desc}</p>
                <p className="text-[9px] text-gray-600 font-mono mt-1.5">+{a.xp || 0} XP</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
```

Add `'achievements'` to the activeTab union in App.tsx. Add to sidebar. Import and render.

Update `GET /api/achievements` to return the `xp` field from `ACHIEVEMENT_META` for each achievement.

---

## VERIFICATION

- [ ] `npm install multer pdf-parse @types/multer` runs without error
- [ ] `tsc --noEmit` zero errors
- [ ] `POST /api/papers/:id/upload-pdf` accepts multipart/form-data, extracts text, returns `{ success, page_count, char_count }`
- [ ] `POST /api/papers/:id/ask` answers questions from full text when available, falls back to abstract
- [ ] PDF Q&A panel shows "Upload PDF" when no full text; shows char count when uploaded
- [ ] 4 quick-question chips appear before any Q&A answer
- [ ] Answer shows "📄 From full text" vs "📋 From abstract only" badge
- [ ] `GET /api/papers/network` returns nodes + edges for user's papers
- [ ] PaperNetworkGraph renders force-directed D3 canvas animation
- [ ] Hovering a node shows paper title, authors, year tooltip
- [ ] Clicking a node navigates to that paper in the list view
- [ ] "◎ Network" toggle appears in PaperManagement above the table
- [ ] `POST /api/papers/:id/generate-cards` generates 5 review cards in DB
- [ ] `GET /api/review/due` returns cards due today with paper metadata
- [ ] `POST /api/review/:cardId/grade` implements SM-2: grade 5 → long interval, grade 0 → next day
- [ ] PaperReview tab renders card-by-card with progress bar
- [ ] 4 grade buttons appear after "Show Answer": Forgot / Hard / Good / Perfect
- [ ] Session completion screen shows correct count + XP earned
- [ ] Empty state: "All caught up!" when no cards due
- [ ] "Generate Review Cards" button in paper detail panel
- [ ] Daily Review shows in App.tsx sidebar under LEARN
- [ ] `POST /api/alerts/preprints/set` saves alert to preprint_alerts table
- [ ] `GET /api/alerts/preprints/new` fetches from bioRxiv API and filters by user topic
- [ ] Preprint results saved to DB (no duplicates)
- [ ] DashboardHome shows preprint panel with "new" badge count
- [ ] HIGH MATCH badge shows on high-relevance preprints
- [ ] 20 achievements in ACHIEVEMENT_META (all with `xp` field)
- [ ] `GET /api/achievements` returns `xp` field for each
- [ ] AchievementWall tab renders unlocked (full color) + locked (grayscale) cards
- [ ] Achievement XP total shown in header
- [ ] Progress bar reflects unlock ratio
- [ ] "Achievements" tab in App.tsx sidebar

## REPORT

Every file modified listed. `tsc --noEmit` clean. Show sample review card JSON and paper network edge JSON.
