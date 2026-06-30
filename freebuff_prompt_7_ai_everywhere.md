# Freebuff Prompt — AI Everywhere: Context-Aware, Visually Rich, Proactive Intelligence

## THE CORE PROBLEM

Every AI call in `server.ts` calls `callAI(prompt, systemPrompt)` with ZERO knowledge of who the user is, what they're researching, what papers they've saved, what experiments they've run, or what their hypothesis is. The AI is completely blind. It responds generically because it has no choice.

Additionally, AI responses are plain markdown strings — no structured output, no charts, no flowcharts, no tables — just text blobs that the frontend renders as markdown.

This prompt fixes both problems completely.

## GROUND RULES

- `tsc --noEmit` zero errors after every task
- No new npm libraries unless explicitly specified
- Never remove existing endpoints or break existing features
- No mock data anywhere

---

## TASK 1 — BUILD THE RESEARCH CONTEXT ENGINE (server.ts)

This is the most important task. Create a function `buildResearchContext(userId: string)` that assembles the user's complete research profile from Supabase and returns it as a structured object. This function will be called at the start of EVERY AI request.

Add this function to `server.ts` after the `requireAuth` middleware:

```typescript
interface ResearchContext {
  profile: {
    tier: string;
    reading_level: string;
    onboarding_topic?: string;
    onboarding_goal?: string;
  };
  activeProject: {
    id: string;
    title: string;
    description: string;
    hypothesis?: string;
  } | null;
  recentLogs: Array<{
    date: string;
    hypothesis: string;
    methodology: string;
    result: string;
    conclusion: string;
  }>;
  papers: Array<{
    title: string;
    authors: string;
    year: number | null;
    abstract?: string;
    key_findings?: string;
  }>;
  recentMemories: Array<{
    memory_type: string;
    content: string;
    source_tool: string;
  }>;
  researchTopic: string;
  isEmpty: boolean;
}

async function buildResearchContext(userId: string): Promise<ResearchContext> {
  try {
    // Fetch all in parallel
    const [profileRes, projectsRes, logsRes, papersRes, memoriesRes] = await Promise.all([
      supabaseAdmin.from('profiles').select('tier, reading_level, onboarding_json').eq('id', userId).single(),
      supabaseAdmin.from('projects').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(1),
      supabaseAdmin.from('experiment_logs').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(5),
      supabaseAdmin.from('papers').select('title, authors, year, abstract, summary_json').eq('user_id', userId).order('created_at', { ascending: false }).limit(8),
      supabaseAdmin.from('research_memory').select('memory_type, content, source_tool').eq('user_id', userId).order('created_at', { ascending: false }).limit(6),
    ]);

    const profile = profileRes.data;
    const activeProject = projectsRes.data?.[0] || null;
    const recentLogs = logsRes.data || [];
    const papersRaw = papersRes.data || [];
    const recentMemories = memoriesRes.data || [];

    // Extract topic from onboarding or most recent project
    const onboardingJson = profile?.onboarding_json as any;
    const researchTopic = onboardingJson?.topic || activeProject?.title || activeProject?.description || 'general science research';

    const papers = papersRaw.map(p => ({
      title: p.title,
      authors: p.authors,
      year: p.year,
      abstract: p.abstract ? p.abstract.slice(0, 300) : undefined,
      key_findings: p.summary_json?.key_results ? String(p.summary_json.key_results).slice(0, 200) : undefined,
    }));

    const isEmpty = !activeProject && papers.length === 0 && recentLogs.length === 0;

    return {
      profile: {
        tier: profile?.tier || 'private',
        reading_level: profile?.reading_level || 'high_school',
        onboarding_topic: onboardingJson?.topic,
        onboarding_goal: onboardingJson?.goal,
      },
      activeProject,
      recentLogs,
      papers,
      recentMemories,
      researchTopic,
      isEmpty,
    };
  } catch (err) {
    console.warn('[buildResearchContext] Failed to build context:', err);
    return {
      profile: { tier: 'private', reading_level: 'high_school' },
      activeProject: null,
      recentLogs: [],
      papers: [],
      recentMemories: [],
      researchTopic: 'general science',
      isEmpty: true,
    };
  }
}

function formatContextForPrompt(ctx: ResearchContext): string {
  if (ctx.isEmpty) return '';

  const lines: string[] = ['--- STUDENT RESEARCH PROFILE ---'];

  if (ctx.researchTopic) {
    lines.push(`Research Topic: ${ctx.researchTopic}`);
  }
  if (ctx.profile.onboarding_goal) {
    lines.push(`Student Goal: ${ctx.profile.onboarding_goal}`);
  }
  if (ctx.activeProject) {
    lines.push(`Active Project: "${ctx.activeProject.title}" — ${ctx.activeProject.description || 'no description'}`);
  }
  if (ctx.papers.length > 0) {
    lines.push(`\nPapers in their library (${ctx.papers.length} total):`);
    ctx.papers.slice(0, 5).forEach((p, i) => {
      lines.push(`  ${i + 1}. "${p.title}" (${p.year || 'n/d'}) by ${p.authors || 'unknown'}`);
      if (p.key_findings) lines.push(`     Key findings: ${p.key_findings}`);
    });
  }
  if (ctx.recentLogs.length > 0) {
    lines.push(`\nRecent experiment logs (${ctx.recentLogs.length} total):`);
    ctx.recentLogs.slice(0, 3).forEach((log, i) => {
      lines.push(`  ${i + 1}. Hypothesis: "${log.hypothesis}" → Result: "${log.result}" → Conclusion: "${log.conclusion}"`);
    });
  }
  if (ctx.recentMemories.length > 0) {
    lines.push(`\nRecent research insights:`);
    ctx.recentMemories.slice(0, 4).forEach(m => {
      lines.push(`  [${m.memory_type}] ${m.content}`);
    });
  }
  lines.push('--- END PROFILE ---\n');
  lines.push('Use this profile to make your response specific and relevant to this student\'s actual research. Reference their papers, project, or experiment results where relevant. Do NOT mention this context block explicitly — just use it.');

  return lines.join('\n');
}
```

Now update `callAI` to accept an optional `context` parameter:

```typescript
async function callAI(
  prompt: string,
  systemPrompt: string,
  toolName: string = "general",
  isDeepResearch: boolean = false,
  res?: any,
  context?: ResearchContext  // ADD THIS PARAMETER
): Promise<string> {
  const prefix = getSystemPromptPrefix();
  const contextBlock = context ? formatContextForPrompt(context) : '';
  systemPrompt = `${prefix}${contextBlock ? contextBlock + '\n\n' : ''}${systemPrompt}`;
  // ... rest unchanged
}
```

Do the same for `callDeepResearchAI` — add the optional `context?: ResearchContext` parameter and inject `formatContextForPrompt(context)` into the system prompt.

---

## TASK 2 — INJECT CONTEXT INTO EVERY AI ENDPOINT (server.ts)

For EVERY endpoint that calls `callAI` or `callDeepResearchAI`, add these two lines at the START of the handler (after auth check):

```typescript
const ctx = await buildResearchContext(req.user.id);
```

Then pass `ctx` as the last argument to every `callAI` / `callDeepResearchAI` call in that handler.

Here is the complete list of endpoints that need this change — find each one and update it:

1. `POST /api/ai/deep-research` — inject ctx into all 5 AI calls inside the pipeline
2. `POST /api/ai/literature-review` — inject ctx into all AI calls
3. `POST /api/ai/peer-review` — inject ctx (so the review knows the student's field)
4. `POST /api/ai/daily-briefing` — inject ctx (it already reads projects/papers but doesn't pass to AI)
5. `POST /api/ai/lab/review` — inject ctx (so AI review references the student's actual research context)
6. `POST /api/ai/lab/suggest-next` — inject ctx
7. `POST /api/ai/inventory/safety` — inject ctx (so AI can reference what experiment the reagent is for)
8. `POST /api/ai/simulation/build-model` — inject ctx (so model is relevant to the student's field)
9. `POST /api/ai/simulation/analyse` — inject ctx
10. `POST /api/ai/autopilot/synthesize` — inject ctx into all 3 AI calls
11. `POST /api/ai/gap` — inject ctx
12. `POST /api/protocols` / `POST /api/ai/protocol` — inject ctx (so protocol is specific to the student's reagents/conditions from their papers)
13. `POST /api/ai/protocol/flowchart` — inject ctx
14. `POST /api/ai/writing/suggest-continuation` — inject ctx (most important — AI should write in the student's voice/topic)
15. `POST /api/ai/papers/connections` — inject ctx
16. `POST /api/lessons/generate` — inject ctx (LearnThis lessons should relate to the student's actual experiment)
17. `POST /api/ai/troubleshooting` (or whatever the troubleshooting endpoint is named) — inject ctx
18. `POST /api/ai/data/interpret` — inject ctx (so interpretation references the student's experiment)
19. `POST /api/ai/onboarding/generate-roadmap` — inject ctx
20. `POST /api/ai/copilot/chat` (Helix chat) — inject ctx into every Helix response

For the Helix/copilot chat endpoint specifically, update the system prompt to explicitly instruct the AI to use the context:

```typescript
const helixSystemPrompt = `You are Helix, an AI research companion for a student scientist. You are warm, encouraging, and brilliant. You know exactly what this student is working on — their papers, their experiments, their hypothesis.

${formatContextForPrompt(ctx)}

When answering, be SPECIFIC to this student's research. Don't give generic answers. If they ask "what should I do next?", look at their actual experiment logs and papers to give a concrete answer. If they say "help me understand X", connect X to their actual project. You are their personal research mentor — not a generic chatbot.

Current tool the student is using: ${activeTab || 'general workspace'}`;
```

---

## TASK 3 — STRUCTURED AI RESPONSE FORMAT

Right now AI returns plain markdown strings. Replace this with a structured response system.

### 3A — Define the response format

AI endpoints should return a structured object instead of a plain string. Create this interface (add to server.ts):

```typescript
interface AIBlock {
  type: 'text' | 'callout' | 'table' | 'chart' | 'flowchart' | 'equation' | 'code' | 'contradiction' | 'insight' | 'next_steps';
  content: any;
  label?: string;
  color?: 'teal' | 'amber' | 'red' | 'blue' | 'green';
}

interface StructuredAIResponse {
  blocks: AIBlock[];
  summary: string;      // 1-sentence tldr for the activity feed
  confidence: 'high' | 'medium' | 'low';
  sources?: string[];   // PMIDs or paper titles cited
  follow_up_actions?: Array<{ label: string; tab: string; prefill?: string }>;
}
```

### 3B — New `callAIStructured` function

Add a new function to server.ts:

```typescript
async function callAIStructured(
  prompt: string,
  systemPrompt: string,
  toolName: string = "general",
  context?: ResearchContext
): Promise<StructuredAIResponse> {
  const structuredInstruction = `
RESPONSE FORMAT — You MUST return a valid JSON object with this exact schema. Do not return plain text or markdown.
{
  "blocks": [
    // Array of content blocks. Use multiple block types, never just one text block.
    // Available types:
    // { "type": "text", "content": "paragraph text here" }
    // { "type": "callout", "content": "important insight", "label": "Key Finding", "color": "teal" }
    // { "type": "table", "content": { "headers": ["Col1", "Col2"], "rows": [["a","b"],["c","d"]] }, "label": "Table title" }
    // { "type": "chart", "content": { "chartType": "bar"|"line"|"scatter", "data": [{"x": "label", "y": 42}], "xKey": "x", "yKey": "y", "title": "Chart title" } }
    // { "type": "flowchart", "content": { "nodes": [{"id":"1","label":"Start","type":"start"}], "edges": [{"from":"1","to":"2"}] } }
    // { "type": "equation", "content": "LaTeX string here e.g. E = mc^2" }
    // { "type": "code", "content": "code string", "label": "language" }
    // { "type": "contradiction", "content": "description of contradiction found", "color": "amber" }
    // { "type": "insight", "content": "important insight", "color": "teal" }
    // { "type": "next_steps", "content": ["step 1", "step 2", "step 3"] }
  ],
  "summary": "One sentence summary of the response for the activity feed",
  "confidence": "high" | "medium" | "low",
  "sources": ["PMID or paper title if referenced"],
  "follow_up_actions": [
    { "label": "Button label", "tab": "tabname", "prefill": "optional text to prefill the tab with" }
  ]
}

RULES:
- ALWAYS include at least 3 different block types — never return a single text block
- If you have data with numbers → use a chart block
- If you have a process or sequence → use a flowchart block
- If you have a comparison → use a table block
- If you found something important → use a callout or insight block
- Always end with a next_steps block with 2-3 concrete actions the student can take
- follow_up_actions tabs must be one of: papers, protocols, simulation, meta, data, writing_assistant, synthesis, projects, experimental_design, sequence_editor, systematic, troubleshooting, literature_review
`;

  const fullSystemPrompt = `${systemPrompt}\n\n${structuredInstruction}`;
  const rawResponse = await callAI(prompt, fullSystemPrompt, toolName, false, undefined, context);

  try {
    const parsed = extractCleanJson(rawResponse) as StructuredAIResponse;
    if (!parsed.blocks || !Array.isArray(parsed.blocks)) throw new Error('Invalid blocks');
    return parsed;
  } catch {
    // Fallback: wrap plain text in a text block
    return {
      blocks: [{ type: 'text', content: rawResponse }],
      summary: rawResponse.slice(0, 100),
      confidence: 'medium',
      sources: [],
      follow_up_actions: [],
    };
  }
}
```

### 3C — Upgrade these endpoints to use `callAIStructured`

Update the following endpoints to call `callAIStructured` instead of `callAI` and return the structured response:

1. `POST /api/ai/lab/review` — return `{ structured: StructuredAIResponse }` alongside the existing JSON fields for backward compat
2. `POST /api/ai/lab/suggest-next` — return `{ structured: StructuredAIResponse }`
3. `POST /api/ai/troubleshooting` — return `{ structured: StructuredAIResponse }`
4. `POST /api/ai/simulation/analyse` — return `{ structured: StructuredAIResponse }`
5. `POST /api/ai/data/interpret` — return `{ structured: StructuredAIResponse }`
6. `POST /api/ai/papers/connections` — return `{ structured: StructuredAIResponse }`
7. `POST /api/ai/copilot/chat` (Helix) — return `{ structured: StructuredAIResponse }`
8. `POST /api/ai/peer-review` — return `{ structured: StructuredAIResponse }` alongside existing JSON

Keep the existing JSON field names (e.g. `what_recorded_well`, `what_missing`) for backward compat — just ADD a `structured` field to the response object.

---

## TASK 4 — STRUCTURED RESPONSE RENDERER (frontend)

Create `src/components/AIResponseRenderer.tsx` — a universal component that takes a `StructuredAIResponse` and renders each block type beautifully.

```tsx
import React from 'react';
import Markdown from 'react-markdown';
import { LineChart, BarChart, ScatterChart, Line, Bar, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Lightbulb, AlertTriangle, ChevronRight, ArrowRight } from 'lucide-react';

interface AIBlock {
  type: 'text' | 'callout' | 'table' | 'chart' | 'flowchart' | 'equation' | 'code' | 'contradiction' | 'insight' | 'next_steps';
  content: any;
  label?: string;
  color?: 'teal' | 'amber' | 'red' | 'blue' | 'green';
}

interface StructuredAIResponse {
  blocks: AIBlock[];
  summary?: string;
  confidence?: 'high' | 'medium' | 'low';
  sources?: string[];
  follow_up_actions?: Array<{ label: string; tab: string; prefill?: string }>;
}

interface Props {
  response: StructuredAIResponse;
  onNavigate?: (tab: string, prefill?: string) => void;
}

const COLOR_MAP = {
  teal: '#00C2A8',
  amber: '#F59E0B',
  red: '#EF4444',
  blue: '#3B82F6',
  green: '#22C55E',
};

function FlowchartBlock({ nodes, edges }: { nodes: any[]; edges: any[] }) {
  // Simple vertical SVG flowchart
  const nodeHeight = 48;
  const nodeWidth = 220;
  const verticalGap = 60;
  const svgHeight = nodes.length * (nodeHeight + verticalGap) + 20;
  const cx = 260;

  return (
    <svg viewBox={`0 0 520 ${svgHeight}`} className="w-full" xmlns="http://www.w3.org/2000/svg">
      {nodes.map((node, i) => {
        const y = 20 + i * (nodeHeight + verticalGap);
        const isDecision = node.type === 'decision';
        const isStartEnd = node.type === 'start' || node.type === 'end';
        return (
          <g key={node.id} style={{ opacity: 0, animation: `fadeIn 0.3s ease ${i * 0.1}s forwards` }}>
            {/* Draw edge from previous node */}
            {i > 0 && (
              <line
                x1={cx} y1={20 + (i - 1) * (nodeHeight + verticalGap) + nodeHeight}
                x2={cx} y2={y}
                stroke="#00C2A8" strokeWidth="2"
              />
            )}
            {/* Arrow */}
            {i > 0 && (
              <polygon
                points={`${cx - 6},${y - 6} ${cx + 6},${y - 6} ${cx},${y}`}
                fill="#00C2A8"
              />
            )}
            {/* Node shape */}
            {isDecision ? (
              <polygon
                points={`${cx},${y} ${cx + nodeWidth / 2},${y + nodeHeight / 2} ${cx},${y + nodeHeight} ${cx - nodeWidth / 2},${y + nodeHeight / 2}`}
                fill="#1a1200" stroke="#F59E0B" strokeWidth="1.5"
              />
            ) : isStartEnd ? (
              <rect x={cx - nodeWidth / 2} y={y} width={nodeWidth} height={nodeHeight} rx={nodeHeight / 2}
                fill="#00C2A8" />
            ) : (
              <g>
                <rect x={cx - nodeWidth / 2} y={y} width={nodeWidth} height={nodeHeight}
                  fill="#071420" stroke="#1A3347" strokeWidth="1" />
                <rect x={cx - nodeWidth / 2} y={y} width={4} height={nodeHeight} fill="#00C2A8" />
              </g>
            )}
            {/* Label */}
            <text
              x={cx} y={y + nodeHeight / 2 + 5}
              textAnchor="middle" fontSize="11" fontFamily="monospace"
              fill={isStartEnd ? '#0A1628' : '#ffffff'}
            >
              {node.label.length > 28 ? node.label.slice(0, 25) + '...' : node.label}
            </text>
          </g>
        );
      })}
      <style>{`@keyframes fadeIn { from { opacity:0; transform: translateY(6px); } to { opacity:1; transform: translateY(0); } }`}</style>
    </svg>
  );
}

export default function AIResponseRenderer({ response, onNavigate }: Props) {
  if (!response?.blocks?.length) return null;

  const confidenceColor = response.confidence === 'high' ? '#22C55E' : response.confidence === 'low' ? '#EF4444' : '#F59E0B';

  return (
    <div className="space-y-4">
      {/* Confidence badge */}
      {response.confidence && (
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: confidenceColor }} />
          <span className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">
            AI Confidence: {response.confidence}
          </span>
        </div>
      )}

      {/* Render each block */}
      {response.blocks.map((block, idx) => {
        switch (block.type) {

          case 'text':
            return (
              <div key={idx} className="prose prose-invert prose-sm max-w-none text-gray-300 leading-relaxed">
                <Markdown>{block.content}</Markdown>
              </div>
            );

          case 'callout':
          case 'insight': {
            const color = COLOR_MAP[block.color || 'teal'];
            return (
              <div key={idx} className="flex gap-3 p-3 rounded" style={{ backgroundColor: `${color}10`, borderLeft: `3px solid ${color}` }}>
                <Lightbulb className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color }} />
                <div>
                  {block.label && <p className="text-[10px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color }}>{block.label}</p>}
                  <p className="text-xs text-white leading-relaxed">{block.content}</p>
                </div>
              </div>
            );
          }

          case 'contradiction': {
            return (
              <div key={idx} className="flex gap-3 p-3 rounded bg-amber-950/30 border-l-2 border-amber-500">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-400" />
                <div>
                  <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-400 mb-1">Contradiction Detected</p>
                  <p className="text-xs text-white leading-relaxed">{block.content}</p>
                </div>
              </div>
            );
          }

          case 'table': {
            const { headers, rows } = block.content || {};
            if (!headers || !rows) return null;
            return (
              <div key={idx}>
                {block.label && <p className="text-[10px] font-mono text-gray-400 uppercase tracking-widest mb-2">{block.label}</p>}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#00C2A8]/10">
                        {headers.map((h: string, i: number) => (
                          <th key={i} className="text-left px-3 py-2 text-[#00C2A8] font-mono font-bold border border-[#1A3347]">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row: string[], ri: number) => (
                        <tr key={ri} className={ri % 2 === 0 ? 'bg-[#071420]' : 'bg-[#0A1628]'}>
                          {row.map((cell: string, ci: number) => (
                            <td key={ci} className="px-3 py-2 text-gray-300 border border-[#1A3347]">{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          }

          case 'chart': {
            const { chartType, data, xKey, yKey, title } = block.content || {};
            if (!data?.length) return null;
            return (
              <div key={idx}>
                {title && <p className="text-[10px] font-mono text-gray-400 uppercase tracking-widest mb-2">{title}</p>}
                <ResponsiveContainer width="100%" height={200}>
                  {chartType === 'bar' ? (
                    <BarChart data={data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                      <XAxis dataKey={xKey} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#071420', border: '1px solid #1A3347', fontSize: 11 }} />
                      <Bar dataKey={yKey} fill="#00C2A8" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  ) : (
                    <LineChart data={data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                      <XAxis dataKey={xKey} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#071420', border: '1px solid #1A3347', fontSize: 11 }} />
                      <Line type="monotone" dataKey={yKey} stroke="#00C2A8" dot={false} strokeWidth={2} />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              </div>
            );
          }

          case 'flowchart': {
            const { nodes, edges } = block.content || {};
            if (!nodes?.length) return null;
            return (
              <div key={idx} className="bg-[#040D18] border border-[#1A3347] rounded p-2">
                {block.label && <p className="text-[10px] font-mono text-[#00C2A8] uppercase tracking-widest mb-2 px-2">{block.label}</p>}
                <FlowchartBlock nodes={nodes} edges={edges || []} />
              </div>
            );
          }

          case 'equation': {
            // Render LaTeX using KaTeX if available, otherwise show formatted code block
            return (
              <div key={idx} className="bg-[#040D18] border border-[#1A3347] rounded p-4 text-center">
                <p className="text-[10px] font-mono text-gray-400 mb-2">EQUATION</p>
                <code className="text-[#00C2A8] text-sm font-mono">{block.content}</code>
              </div>
            );
          }

          case 'code': {
            return (
              <div key={idx} className="bg-[#040D18] border border-[#1A3347] rounded overflow-hidden">
                {block.label && (
                  <div className="px-3 py-1.5 bg-[#071420] border-b border-[#1A3347]">
                    <span className="text-[10px] font-mono text-gray-400">{block.label}</span>
                  </div>
                )}
                <pre className="p-4 text-xs text-green-400 font-mono overflow-x-auto leading-relaxed">
                  {block.content}
                </pre>
              </div>
            );
          }

          case 'next_steps': {
            const steps: string[] = Array.isArray(block.content) ? block.content : [block.content];
            return (
              <div key={idx} className="bg-[#071420] border border-[#1A3347] rounded p-3">
                <p className="text-[10px] font-mono text-[#00C2A8] uppercase tracking-widest mb-2">Next Steps</p>
                <div className="space-y-1.5">
                  {steps.map((step, si) => (
                    <div key={si} className="flex items-start gap-2">
                      <ChevronRight className="w-3 h-3 text-[#00C2A8] mt-0.5 flex-shrink-0" />
                      <p className="text-xs text-gray-300">{step}</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          }

          default:
            return null;
        }
      })}

      {/* Sources */}
      {response.sources && response.sources.length > 0 && (
        <div className="pt-2 border-t border-[#1A3347]">
          <p className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mb-1">Sources cited</p>
          <div className="flex flex-wrap gap-1">
            {response.sources.map((src, i) => (
              <span key={i} className="text-[10px] bg-[#071420] border border-[#1A3347] px-2 py-0.5 rounded text-gray-400">{src}</span>
            ))}
          </div>
        </div>
      )}

      {/* Follow-up action buttons */}
      {response.follow_up_actions && response.follow_up_actions.length > 0 && onNavigate && (
        <div className="pt-2">
          <p className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mb-2">Continue your research</p>
          <div className="flex flex-wrap gap-2">
            {response.follow_up_actions.map((action, i) => (
              <button
                key={i}
                onClick={() => onNavigate(action.tab, action.prefill)}
                className="flex items-center gap-1.5 text-[11px] bg-[#00C2A8]/10 hover:bg-[#00C2A8]/20 border border-[#00C2A8]/30 text-[#00C2A8] px-3 py-1.5 rounded transition-colors"
              >
                {action.label}
                <ArrowRight className="w-3 h-3" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
```

---

## TASK 5 — WIRE AIResponseRenderer INTO COMPONENTS

Replace plain markdown rendering with `AIResponseRenderer` in these components. For each one: if the endpoint now returns `{ structured: StructuredAIResponse }`, use the renderer. If the response doesn't have `structured`, fall back to the existing markdown rendering.

**`TroubleshootingMaterials.tsx`** — Replace the markdown output div with:
```tsx
import AIResponseRenderer from './AIResponseRenderer';
// ...
{response?.structured ? (
  <AIResponseRenderer response={response.structured} onNavigate={onSelectTab} />
) : (
  <Markdown>{response?.text || ''}</Markdown>
)}
```

**`HelixMascot.tsx`** (chat messages) — For assistant messages, parse the response. If `message.structured` exists, render with `AIResponseRenderer`. Otherwise render as markdown.

```tsx
{msg.role === 'assistant' && msg.structured ? (
  <AIResponseRenderer response={msg.structured} onNavigate={(tab) => { /* navigate */ }} />
) : (
  <Markdown>{msg.content}</Markdown>
)}
```

**`ProjectLogger.tsx`** (lab review panel) — Replace the 3-section color-coded feedback with `AIResponseRenderer` when `structured` is present.

**`DataHub.tsx`** (AI interpretation card) — Replace the teal info card text with `AIResponseRenderer`.

**`SimulationModels.tsx`** (AI analysis panel) — Replace markdown with `AIResponseRenderer`.

**`PaperManagement.tsx`** (peer review panel) — Show `AIResponseRenderer` for the full peer review when `structured` is present, alongside the existing severity badges.

---

## TASK 6 — PROACTIVE AI INSIGHTS ON THE DASHBOARD

Add a **"Research Intelligence"** panel to `DashboardHome.tsx` that runs a proactive AI analysis when the user has enough data, and shows it WITHOUT the user asking.

**New endpoint** `GET /api/ai/proactive-insights` (requireAuth, GET so it can be called on page load):

```typescript
app.get("/api/ai/proactive-insights", requireAuth, async (req: any, res) => {
  const ctx = await buildResearchContext(req.user.id);
  
  // Don't run if user has insufficient data
  if (ctx.papers.length < 2 && ctx.recentLogs.length < 2) {
    return res.json({ insights: null, reason: 'insufficient_data' });
  }

  const systemPrompt = `You are a proactive AI research advisor. Analyze this student's research data and surface the 3 most important insights they probably haven't noticed. Look for: contradictions between their papers and experiment results, patterns in their experiment failures, gaps between their hypothesis and their evidence, connections between papers that could strengthen their argument.`;

  const userPrompt = `Analyze this student's research profile and return your 3 most important proactive insights. Be specific — reference actual papers, actual experiment results, actual dates if available.`;

  const structured = await callAIStructured(userPrompt, systemPrompt, 'proactive-insights', ctx);
  res.json({ insights: structured });
});
```

In `DashboardHome.tsx`, call this endpoint on mount (after the briefing loads). Show the result in a new panel titled **"What Helix Noticed"** with a small animated Helix icon:

```
┌─────────────────────────────────────────────────────────┐
│ 🔬 What Helix Noticed                       [Refresh]  │
│                                                         │
│ [AIResponseRenderer renders the structured insights]    │
└─────────────────────────────────────────────────────────┘
```

Cache the result in `sessionStorage` (not localStorage) with a 10-minute TTL. Don't re-fetch if cache is fresh.

---

## TASK 7 — CONTRADICTION DETECTOR

After a user adds a new paper OR saves a new experiment log, run a background contradiction check.

**New endpoint** `POST /api/ai/contradiction-check` (requireAuth):

```typescript
app.post("/api/ai/contradiction-check", requireAuth, async (req: any, res) => {
  const ctx = await buildResearchContext(req.user.id);
  if (ctx.papers.length < 2) return res.json({ contradictions: [] });

  const systemPrompt = `You are a scientific integrity checker. Compare the papers and experiment logs below and identify any contradictions, inconsistencies, or tensions. A contradiction is when: Paper A says X but Paper B says not-X, or an experiment result contradicts what a paper predicts, or a conclusion in one log contradicts a conclusion in another.`;
  
  const userPrompt = `Check for contradictions in this student's research and return a structured response. If no contradictions exist, say so clearly in a callout block.`;
  
  const structured = await callAIStructured(userPrompt, systemPrompt, 'contradiction-check', ctx);
  res.json({ structured });
});
```

Call this endpoint (fire-and-forget) whenever:
- A paper is added (`POST /api/papers` success)
- An experiment log is added (`POST /api/projects/:id/logs` success)

In `DashboardHome.tsx`, show a "⚠️ Contradiction Detected" amber badge in the header if the most recent contradiction check found any. Clicking it opens a modal with the full `AIResponseRenderer` output.

---

## TASK 8 — SMART PROTOCOL CUSTOMIZATION

In `ProtocolGenerator.tsx`, the existing "Customize with my papers" banner triggers a pre-fill. Upgrade this so the AI actually reads the paper abstracts/summaries and generates a truly customized protocol.

When the user clicks "Customize with my papers →", call a new endpoint:

`POST /api/ai/protocol/customize-from-papers` (requireAuth):
```
Body: { protocolType: string, paperIds?: string[] }
```

Server handler:
```typescript
const ctx = await buildResearchContext(req.user.id);
const relevantPapers = ctx.papers.filter(p => /* match by protocol type keyword in title/abstract */);

const systemPrompt = `You are an expert protocol writer. Generate a customized ${protocolType} protocol that is specifically tailored to this student's research context. Reference their actual papers. Use conditions, concentrations, or cell lines mentioned in their papers if present. Generate a structured response.`;
```

Return a `StructuredAIResponse` — render it in the protocol output panel with `AIResponseRenderer`.

---

## TASK 9 — AI-POWERED EXPERIMENT LOG ANALYSIS

In `ProjectLogger.tsx`, after the user has ≥3 logs, add a panel below the log list: **"Pattern Analysis"** with a "Run Analysis" button.

`POST /api/ai/logs/pattern-analysis` (requireAuth):
```
Body: { project_id: string }
```

Server:
```typescript
const ctx = await buildResearchContext(req.user.id);
const projectLogs = await supabaseAdmin.from('experiment_logs').select('*').eq('project_id', req.body.project_id).eq('user_id', req.user.id).order('created_at');

const systemPrompt = `Analyze this sequence of experiment logs and identify: (1) any repeating patterns in failures, (2) which variables correlate with success, (3) what the data suggests about the hypothesis, (4) what the student should change in their next experiment. Be specific — cite the actual log dates and results.`;
```

Return `StructuredAIResponse` with blocks including: insight callouts for patterns found, a table of experiments vs outcomes, a next_steps block with specific suggestions, and a chart block if there are enough data points to visualize.

Render with `AIResponseRenderer` in a collapsible panel.

---

## VERIFICATION

- [ ] `tsc --noEmit` zero errors
- [ ] `buildResearchContext` function exists and returns data from Supabase
- [ ] `formatContextForPrompt` returns a filled string when user has papers/logs/project
- [ ] `callAI` accepts an optional `context` parameter
- [ ] At least 10 AI endpoints now call `buildResearchContext` and pass `ctx` to `callAI`
- [ ] `callAIStructured` function exists and returns `StructuredAIResponse`
- [ ] `AIResponseRenderer.tsx` component exists and renders all 9 block types
- [ ] `TroubleshootingMaterials.tsx` uses `AIResponseRenderer`
- [ ] `HelixMascot.tsx` renders structured messages with `AIResponseRenderer`
- [ ] `GET /api/ai/proactive-insights` endpoint exists
- [ ] "What Helix Noticed" panel appears on dashboard when user has ≥2 papers or logs
- [ ] `POST /api/ai/contradiction-check` endpoint exists and is called after paper/log add
- [ ] `POST /api/ai/logs/pattern-analysis` endpoint exists
- [ ] Pattern Analysis panel appears in ProjectLogger for projects with ≥3 logs

## REPORT
Every file created and modified. Confirmation that at least 5 different AI responses now include table, chart, or flowchart blocks (not just text). `tsc --noEmit` confirmation. Any blockers.
