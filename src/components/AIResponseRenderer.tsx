import React, { useMemo } from 'react';
import MarkdownRenderer from './MarkdownRenderer';
import { LineChart, BarChart, ScatterChart, Line, Bar, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { Lightbulb, AlertTriangle, ChevronRight, ArrowRight, Download, ShieldCheck } from 'lucide-react';
import CitationStrip from './CitationStrip';
import TrustBadge from './TrustBadge';

export interface AIBlock {
  type: 'text' | 'callout' | 'table' | 'chart' | 'flowchart' | 'equation' | 'code' | 'contradiction' | 'insight' | 'next_steps';
  content: any;
  label?: string;
  color?: 'teal' | 'amber' | 'red' | 'blue' | 'green';
}

export interface StructuredAIResponse {
  follow_up_questions?: string[];
  blocks: AIBlock[];
  summary?: string;
  confidence?: 'high' | 'medium' | 'low';
  sources?: string[];
  citations?: Array<{ pmid: string; title: string; authors: string; year: number; url: string }>;
  follow_up_actions?: Array<{ label: string; tab: string; prefill?: string }>;
}

interface Props {
  response: StructuredAIResponse;
  onNavigate?: (tab: string, prefill?: string) => void;
  onFollowUp?: (question: string) => void;
}

const COLOR_MAP = {
  teal: '#8b5cf6',
  amber: '#F59E0B',
  red: '#EF4444',
  blue: '#3B82F6',
  green: '#22C55E',
};

// Renders markdown text with inline [PMID:XXXXXXX] transformed into teal clickable chips

// Follow-up question chips
interface FollowUpChipsProps {
  questions: string[];
  onAsk: (question: string) => void;
}

export function FollowUpChips({ questions, onAsk }: FollowUpChipsProps) {
  if (!questions?.length) return null;
  return (
    <div className="mt-3 pt-3 border-t border-[#2a3050]">
      <p className="text-[13px] font-mono text-gray-500 tracking-widest mb-2">Ask next →</p>
      <div className="flex flex-wrap gap-2">
        {questions.map((q, i) => (
          <button key={i} onClick={() => onAsk(q)}
            className="text-sm text-gray-300 bg-[#2a3050] hover:bg-[#8b5cf6]/20 hover:text-[#8b5cf6] hover:border-[#8b5cf6]/40 border border-[#2a3050] px-3 py-1.5 rounded-full transition-all duration-200 text-left">
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

function MarkdownBlock({ content }: { content: string }) {
  // Pre-process: replace [PMID:XXXXXXX] with markdown links
  const processed = content.replace(
    /\[PMID:(\d+)\]/g,
    (_: string, pmid: string) => `[PMID:${pmid}](https://pubmed.ncbi.nlm.nih.gov/${pmid}/)`
  );
  return <MarkdownRenderer>{processed}</MarkdownRenderer>;
}

function FlowchartBlock({ nodes, edges }: { nodes: any[]; edges: any[] }) {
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
            {i > 0 && (
              <line x1={cx} y1={20 + (i - 1) * (nodeHeight + verticalGap) + nodeHeight} x2={cx} y2={y} stroke="#8b5cf6" strokeWidth="2" />
            )}
            {i > 0 && <polygon points={`${cx - 6},${y - 6} ${cx + 6},${y - 6} ${cx},${y}`} fill="#8b5cf6" />}
            {isDecision ? (
              <polygon points={`${cx},${y} ${cx + nodeWidth / 2},${y + nodeHeight / 2} ${cx},${y + nodeHeight} ${cx - nodeWidth / 2},${y + nodeHeight / 2}`} fill="#1a1200" stroke="#F59E0B" strokeWidth="1.5" />
            ) : isStartEnd ? (
              <rect x={cx - nodeWidth / 2} y={y} width={nodeWidth} height={nodeHeight} rx={nodeHeight / 2} fill="#8b5cf6" />
            ) : (
              <g>
                <rect x={cx - nodeWidth / 2} y={y} width={nodeWidth} height={nodeHeight} fill="#1f1634" stroke="#322154" strokeWidth="1" />
                <rect x={cx - nodeWidth / 2} y={y} width={4} height={nodeHeight} fill="#8b5cf6" />
              </g>
            )}
            <text x={cx} y={y + nodeHeight / 2 + 5} textAnchor="middle" fontSize="11" fontFamily="monospace" fill={isStartEnd ? '#0A1628' : '#ffffff'}>
              {node.label.length > 28 ? node.label.slice(0, 25) + '...' : node.label}
            </text>
          </g>
        );
      })}
      <style>{`@keyframes fadeIn { from { opacity:0; transform: translateY(6px); } to { opacity:1; transform: translateY(0); } }`}</style>
    </svg>
  );
}

export function ExportMarkdownButton({ content, title, type }: { content: string; title: string; type?: string }) {
  const handleExport = async () => {
    try {
      const resp = await fetch('/api/export/markdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, title, type }),
      });
      if (resp.ok) {
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = title.replace(/[^a-z0-9]/gi, '-').toLowerCase() + '.md';
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch {}
  };

  return (
    <button
      onClick={handleExport}
      className="flex items-center gap-1.5 text-[14px] text-gray-400 hover:text-[#8b5cf6] transition-colors"
      title="Export as Markdown"
    >
      <Download className="w-3 h-3" />
      Export .md
    </button>
  );
}

export interface VerifiedClaim {
  claim: string;
  verdict: 'supported' | 'unsupported' | 'partial' | 'not_found';
  pmid: string | null;
  citation: string | null;
  supporting_sentence?: string | null;
}

export default function AIResponseRenderer({ response, onNavigate, onFollowUp }: Props) {
  if (!response?.blocks?.length) return null;

  const confidenceColor = response.confidence === 'high' ? '#22C55E' : response.confidence === 'low' ? '#EF4444' : '#F59E0B';
  
  // Compute trust level from citations
  const pmids = response.citations?.map(c => c.pmid).filter(Boolean) || [];
  const trustLevel = pmids.length > 0 ? (response.confidence === 'high' ? 'verified' : 'partial') : 'unverified';

  return (
    <div className="space-y-4">
      {/* Trust Badge — always shown at top of every AI response */}
      <TrustBadge
        level={trustLevel}
        verifiedCount={pmids.length}
        totalCount={Math.max(pmids.length, 1)}
        pmids={pmids.slice(0, 5)}
        compact
      />
      
      {response.confidence && (
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: confidenceColor }} />
          <span className="text-[13px] font-mono text-gray-500 tracking-widest">AI Confidence: {response.confidence}</span>
        </div>
      )}

      {response.blocks.map((block, idx) => {
        switch (block.type) {
          case 'text':
            return (
              <MarkdownBlock key={idx} content={block.content as string} />
            );

          case 'callout':
          case 'insight': {
            const color = COLOR_MAP[block.color || 'teal'];
            return (
              <div key={idx} className="flex gap-3 p-3 rounded" style={{ backgroundColor: `${color}10`, borderLeft: `3px solid ${color}` }}>
                <Lightbulb className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color }} />
                <div>
                  {block.label && <p className="text-[13px] font-mono font-bold tracking-widest mb-1" style={{ color }}>{block.label}</p>}
                  <p className="text-sm text-white leading-relaxed">{block.content}</p>
                </div>
              </div>
            );
          }

          case 'contradiction':
            return (
              <div key={idx} className="flex gap-3 p-3 rounded bg-amber-950/30 border-l-2 border-amber-500">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-400" />
                <div>
                  <p className="text-[13px] font-mono font-bold tracking-widest text-amber-400 mb-1">Contradiction Detected</p>
                  <p className="text-sm text-white leading-relaxed">{block.content}</p>
                </div>
              </div>
            );

          case 'table': {
            const { headers, rows } = block.content || {};
            if (!headers || !rows) return null;
            return (
              <div key={idx}>
                {block.label && <p className="text-[13px] font-mono text-gray-400 tracking-widest mb-2">{block.label}</p>}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#8b5cf6]/10">
                        {headers.map((h: string, i: number) => (
                          <th key={i} className="text-left px-3 py-2 text-[#8b5cf6] font-mono font-bold border border-[#322154]">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row: string[], ri: number) => (
                        <tr key={ri} className={ri % 2 === 0 ? 'bg-[#1f1634]' : 'bg-[#0A1628]'}>
                          {row.map((cell: string, ci: number) => (
                            <td key={ci} className="px-3 py-2 text-gray-300 border border-[#322154]">{cell}</td>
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
            const { chartType, data, xKey, yKey, yKey2, title } = block.content || {};
            if (!data?.length) return null;
            return (
              <div key={idx} className="bg-[#040D18] border border-[#322154] p-3">
                {title && <p className="text-[13px] font-mono text-[#8b5cf6] tracking-widest mb-2">{title}</p>}
                <ResponsiveContainer width="100%" height={220}>
                  {chartType === 'bar' ? (
                    <BarChart data={data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#322154" />
                      <XAxis dataKey={xKey} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#1f1634', border: '1px solid #322154', fontSize: 11, color: '#c4b5fd' }} />
                      <Bar dataKey={yKey} fill="#8b5cf6" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  ) : chartType === 'area' ? (
                    <AreaChart data={data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#322154" />
                      <XAxis dataKey={xKey} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#1f1634', border: '1px solid #322154', fontSize: 11, color: '#c4b5fd' }} />
                      <Area type="monotone" dataKey={yKey} stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.15} strokeWidth={2} />
                      {yKey2 && <Area type="monotone" dataKey={yKey2} stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.1} strokeWidth={2} />}
                    </AreaChart>
                  ) : chartType === 'scatter' ? (
                    <ScatterChart>
                      <CartesianGrid strokeDasharray="3 3" stroke="#322154" />
                      <XAxis dataKey={xKey} name={xKey} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <YAxis dataKey={yKey} name={yKey} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#1f1634', border: '1px solid #322154', fontSize: 11, color: '#c4b5fd' }} />
                      <Scatter data={data} fill="#8b5cf6" />
                    </ScatterChart>
                  ) : (
                    <LineChart data={data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#322154" />
                      <XAxis dataKey={xKey} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#1f1634', border: '1px solid #322154', fontSize: 11, color: '#c4b5fd' }} />
                      <Line type="monotone" dataKey={yKey} stroke="#8b5cf6" dot={false} strokeWidth={2} />
                      {yKey2 && <Line type="monotone" dataKey={yKey2} stroke="#F59E0B" dot={false} strokeWidth={2} />}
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
              <div key={idx} className="bg-[#040D18] border border-[#322154] rounded p-2">
                {block.label && <p className="text-[13px] font-mono text-[#8b5cf6] tracking-widest mb-2 px-2">{block.label}</p>}
                <FlowchartBlock nodes={nodes} edges={edges || []} />
              </div>
            );
          }

          case 'equation':
            return (
              <div key={idx} className="bg-[#040D18] border border-[#322154] rounded p-4 text-center">
                <p className="text-[13px] font-mono text-gray-400 mb-2">Equation</p>
                <code className="text-[#8b5cf6] text-base font-mono">{block.content}</code>
              </div>
            );

          case 'code':
            return (
              <div key={idx} className="bg-[#040D18] border border-[#322154] rounded overflow-hidden">
                {block.label && (
                  <div className="px-3 py-1.5 bg-[#1f1634] border-b border-[#322154]">
                    <span className="text-[13px] font-mono text-gray-400">{block.label}</span>
                  </div>
                )}
                <pre className="p-4 text-sm text-green-400 font-mono overflow-x-auto leading-relaxed">{block.content}</pre>
              </div>
            );

          case 'next_steps': {
            const steps: string[] = Array.isArray(block.content) ? block.content : [block.content];
            return (
              <div key={idx} className="bg-[#1f1634] border border-[#322154] rounded p-3">
                <p className="text-[13px] font-mono text-[#8b5cf6] tracking-widest mb-2">Next Steps</p>
                <div className="space-y-1.5">
                  {steps.map((step, si) => (
                    <div key={si} className="flex items-start gap-2">
                      <ChevronRight className="w-3 h-3 text-[#8b5cf6] mt-0.5 flex-shrink-0" />
                      <p className="text-sm text-gray-300">{step}</p>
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

      {response.citations && response.citations.length > 0 && (
        <CitationStrip citations={response.citations} />
      )}

      {response.follow_up_questions && response.follow_up_questions.length > 0 && onFollowUp && (
        <FollowUpChips questions={response.follow_up_questions} onAsk={onFollowUp} />
      )}

      {(!response.citations || response.citations.length === 0) && response.sources && response.sources.length > 0 && (
        <div className="pt-2 border-t border-[#322154]">
          <p className="text-[12px] font-mono text-gray-500 tracking-widest mb-1">Sources cited</p>
          <div className="flex flex-wrap gap-1">
            {response.sources.map((src, i) => (
              <span key={i} className="text-[13px] bg-[#1f1634] border border-[#322154] px-2 py-0.5 rounded text-gray-400">{src}</span>
            ))}
          </div>
        </div>
      )}

      {response.follow_up_actions && response.follow_up_actions.length > 0 && onNavigate && (
        <div className="pt-2">
          <p className="text-[12px] font-mono text-gray-500 tracking-widest mb-2">Continue your research</p>
          <div className="flex flex-wrap gap-2">
            {response.follow_up_actions.map((action, i) => (
              <button
                key={i}
                onClick={() => onNavigate(action.tab, action.prefill)}
                className="flex items-center gap-1.5 text-[14px] bg-[#8b5cf6]/10 hover:bg-[#8b5cf6]/20 border border-[#8b5cf6]/30 text-[#8b5cf6] px-3 py-1.5 rounded transition-colors"
              >
                {action.label} <ArrowRight className="w-3 h-3" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
