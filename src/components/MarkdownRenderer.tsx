import React, { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from "recharts";
import "katex/dist/katex.min.css";

// ── Chart colours ────────────────────────────────────────────────────────────
const COLORS = ["#14b8a6", "#6366f1", "#f59e0b", "#ef4444", "#10b981", "#8b5cf6", "#f97316"];

// ── Parse a ```chart block ───────────────────────────────────────────────────
interface ChartSpec {
  type: "bar" | "line" | "pie";
  title?: string;
  xKey?: string;
  yKey?: string | string[];
  data: Record<string, any>[];
}

function ChartBlock({ raw }: { raw: string }) {
  const spec: ChartSpec | null = useMemo(() => {
    try { return JSON.parse(raw) as ChartSpec; }
    catch { return null; }
  }, [raw]);

  if (!spec || !spec.data?.length) {
    return (
      <pre className="bg-[#0d1f33] border border-red-500/30 rounded-lg p-3 text-red-400 text-xs">
        ⚠ Invalid chart JSON
      </pre>
    );
  }

  const xKey = spec.xKey || Object.keys(spec.data[0])[0];
  const rawY = spec.yKey || Object.keys(spec.data[0]).filter(k => k !== xKey);
  const yKeys: string[] = Array.isArray(rawY) ? rawY : [rawY];

  return (
    <div className="my-4 bg-[#0a1628] border border-[#1A3347] rounded-xl p-4">
      {spec.title && <p className="text-teal-400 text-xs font-semibold mb-3 uppercase tracking-wide">{spec.title}</p>}
      <ResponsiveContainer width="100%" height={220}>
        {spec.type === "pie" ? (
          <PieChart>
            <Pie data={spec.data} dataKey={yKeys[0]} nameKey={xKey} cx="50%" cy="50%" outerRadius={80} label>
              {spec.data.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip contentStyle={{ background: "#0d1f33", border: "1px solid #1A3347", borderRadius: 8 }} />
            <Legend />
          </PieChart>
        ) : spec.type === "line" ? (
          <LineChart data={spec.data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
            <XAxis dataKey={xKey} tick={{ fill: "#94a3b8", fontSize: 11 }} />
            <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
            <Tooltip contentStyle={{ background: "#0d1f33", border: "1px solid #1A3347", borderRadius: 8 }} />
            <Legend />
            {yKeys.map((k, i) => <Line key={k} type="monotone" dataKey={k} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={false} />)}
          </LineChart>
        ) : (
          <BarChart data={spec.data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
            <XAxis dataKey={xKey} tick={{ fill: "#94a3b8", fontSize: 11 }} />
            <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
            <Tooltip contentStyle={{ background: "#0d1f33", border: "1px solid #1A3347", borderRadius: 8 }} />
            <Legend />
            {yKeys.map((k, i) => <Bar key={k} dataKey={k} fill={COLORS[i % COLORS.length]} radius={[3, 3, 0, 0]} />)}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

// ── Main renderer ────────────────────────────────────────────────────────────
interface MarkdownRendererProps {
  children: string;
  className?: string;
}

export default function MarkdownRenderer({ children, className = "" }: MarkdownRendererProps) {
  return (
    <div className={`markdown-body ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          // ── Code blocks ──────────────────────────────────────────────────
          code({ node, className: cls, children: codeChildren, ...props }: any) {
            const match = /language-(\w+)/.exec(cls || "");
            const lang = match?.[1] || "";
            const inline = !match && !String(codeChildren).includes("\n");

            if (inline) {
              return (
                <code className="bg-[#1A3347] text-teal-300 px-1.5 py-0.5 rounded text-[0.8em] font-mono" {...props}>
                  {codeChildren}
                </code>
              );
            }

            if (lang === "chart") {
              return <ChartBlock raw={String(codeChildren).trim()} />;
            }

            return (
              <div className="my-3 rounded-xl overflow-hidden border border-[#1A3347]">
                <div className="flex items-center justify-between bg-[#0d1f33] px-3 py-1.5 border-b border-[#1A3347]">
                  <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">{lang || "code"}</span>
                </div>
                <SyntaxHighlighter
                  style={vscDarkPlus}
                  language={lang || "text"}
                  PreTag="div"
                  customStyle={{ margin: 0, background: "#080f1e", padding: "12px 16px", fontSize: "0.78rem", lineHeight: 1.6 }}
                >
                  {String(codeChildren).replace(/\n$/, "")}
                </SyntaxHighlighter>
              </div>
            );
          },

          // ── Tables ───────────────────────────────────────────────────────
          table({ children: tc }: any) {
            return (
              <div className="my-4 overflow-x-auto rounded-xl border border-[#1A3347]">
                <table className="w-full text-xs border-collapse">{tc}</table>
              </div>
            );
          },
          thead({ children: tc }: any) {
            return <thead className="bg-[#0d1f33]">{tc}</thead>;
          },
          tbody({ children: tc }: any) {
            return <tbody className="divide-y divide-[#1A3347]">{tc}</tbody>;
          },
          tr({ children: tc }: any) {
            return <tr className="hover:bg-[#0d1f33]/50 transition-colors">{tc}</tr>;
          },
          th({ children: tc }: any) {
            return <th className="px-4 py-2.5 text-left text-teal-400 font-semibold text-[10px] uppercase tracking-widest border-b border-[#1A3347]">{tc}</th>;
          },
          td({ children: tc }: any) {
            return <td className="px-4 py-2.5 text-slate-300">{tc}</td>;
          },

          // ── Headings ─────────────────────────────────────────────────────
          h1({ children: hc }: any) { return <h1 className="text-lg font-bold text-white mt-5 mb-2 border-b border-[#1A3347] pb-1">{hc}</h1>; },
          h2({ children: hc }: any) { return <h2 className="text-base font-bold text-teal-300 mt-4 mb-2">{hc}</h2>; },
          h3({ children: hc }: any) { return <h3 className="text-sm font-semibold text-slate-200 mt-3 mb-1">{hc}</h3>; },
          h4({ children: hc }: any) { return <h4 className="text-xs font-semibold text-slate-300 mt-2 mb-1">{hc}</h4>; },

          // ── Paragraphs ───────────────────────────────────────────────────
          p({ children: pc }: any) { return <p className="text-slate-300 text-xs leading-relaxed mb-2">{pc}</p>; },

          // ── Lists ────────────────────────────────────────────────────────
          ul({ children: lc }: any) { return <ul className="list-disc list-inside space-y-1 text-slate-300 text-xs my-2 pl-2">{lc}</ul>; },
          ol({ children: lc }: any) { return <ol className="list-decimal list-inside space-y-1 text-slate-300 text-xs my-2 pl-2">{lc}</ol>; },
          li({ children: lc }: any) { return <li className="leading-relaxed">{lc}</li>; },

          // ── Blockquote ───────────────────────────────────────────────────
          blockquote({ children: bc }: any) {
            return (
              <blockquote className="border-l-2 border-teal-500 pl-3 my-3 text-slate-400 italic text-xs">
                {bc}
              </blockquote>
            );
          },

          // ── Links ────────────────────────────────────────────────────────
          a({ href, children: ac }: any) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer"
                className="text-teal-400 hover:text-teal-300 underline underline-offset-2">
                {ac}
              </a>
            );
          },

          // ── Horizontal rule ──────────────────────────────────────────────
          hr() { return <hr className="border-[#1A3347] my-4" />; },

          // ── Strong / em ──────────────────────────────────────────────────
          strong({ children: sc }: any) { return <strong className="text-white font-semibold">{sc}</strong>; },
          em({ children: ec }: any) { return <em className="text-slate-200 italic">{ec}</em>; },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
