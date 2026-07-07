import React, { useState, useMemo } from "react";
import { useAuth } from "../contexts/AuthContext";
import { apiFetch } from "../lib/apiFetch";
import SonarLoader from "./SonarLoader";
import { Search, FileText, CheckCircle, AlertTriangle, ExternalLink, Download, BookOpen, ChevronDown, ChevronRight, Sparkles, RefreshCw } from "lucide-react";
import CitationStrip from "./CitationStrip";
import { FollowUpChips } from "./AIResponseRenderer";

interface LiteratureReviewResult {
  plan: {
    topic: string;
    key_questions: string[];
    databases: string[];
    expected_themes: string[];
    time_period: string;
    task_ledger: string[];
  };
  papers_searched: number;
  papers_included: number;
  papers: Array<{
    id: string;
    title: string;
    authors: string;
    journal: string;
    year: number;
    abstract: string;
  }>;
  synthesis: string;
  gaps: string[];
  provenance: {
    date: string;
    sources_consulted: number;
    sources_accepted: number;
    sources_rejected: number;
    pipeline: string;
    verification_status: string;
  };
  verified_claims: Array<{
    claim: string;
    verdict: "supported" | "unsupported" | "inferred";
    supporting_pmid: string;
    note: string;
  }>;
}

type PipelineStep = "idle" | "planning" | "searching" | "synthesizing" | "verifying" | "done" | "error";

export default function LiteratureReview() {
  const { accessToken } = useAuth();
  const [topic, setTopic] = useState("");
  const [picoJson, setPicoJson] = useState<string>("");
  const [step, setStep] = useState<PipelineStep>("idle");
  const [result, setResult] = useState<LiteratureReviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    plan: true,
    synthesis: true,
    papers: false,
    verification: false,
    provenance: false,
  });
  const [extractionTable, setExtractionTable] = useState<any[] | null>(null);
  const [extractionLoading, setExtractionLoading] = useState(false);
  const [tableFilter, setTableFilter] = useState('All');
  const [activeLitTab, setActiveLitTab] = useState<'synthesis' | 'evidence_table' | 'papers'>('synthesis');

  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;

    setStep("planning");
    setError(null);
    setResult(null);

    try {
      const body: any = { topic: topic.trim() };
      if (picoJson.trim()) {
        try {
          body.pico_json = JSON.parse(picoJson.trim());
        } catch {
          // If not valid JSON, pass as string
          body.pico_json = picoJson.trim();
        }
      }

      setStep("planning");

      const res = await apiFetch("/api/ai/literature-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }, accessToken || undefined);

      const data = await res.json();
      if (data.error) {
        setError(data.error);
        setStep("error");
        return;
      }

      setStep("done");
      setResult(data);
    } catch (err: any) {
      console.error("[LiteratureReview] Error:", err);
      setError(err.message || "Failed to generate literature review.");
      setStep("error");
    }
  };

  
  const handleExtractTable = async () => {
    if (!result || !result.papers?.length) return;
    setExtractionLoading(true);
    try {
      const res = await fetch('/api/ai/literature-review/extract-table', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': accessToken ? `Bearer ${accessToken}` : '' },
        body: JSON.stringify({ papers: result.papers, research_question: topic || result.plan.topic })
      });
      const data = await res.json();
      if (data.table) setExtractionTable(data.table);
    } catch (err) { console.error('[ExtractTable]', err); }
    finally { setExtractionLoading(false); }
  };

  const filteredTableRows = useMemo(() => {
    if (!extractionTable) return [];
    if (tableFilter === 'All') return extractionTable;
    return extractionTable.filter(r => String(r.study_design).toLowerCase().includes(tableFilter.toLowerCase()));
  }, [extractionTable, tableFilter]);

  const exportTableCSV = () => {
    if (!extractionTable?.length) return;
    const headers = ['Title','Year','Authors','Design','Population','Intervention','Outcome','Sample Size','Effect Size','Quality','Key Quote'];
    const csv = [headers.join(','), ...extractionTable.map(r => [
      `"${(r.title||'').replace(/"/g,'""')}"`, r.year||'', `"${(r.authors||'').replace(/"/g,'""')}"`,
      r.study_design||'', `"${(r.population||'').replace(/"/g,'""')}"`,
      `"${(r.intervention||'').replace(/"/g,'""')}"`,
      `"${(r.outcome||'').replace(/"/g,'""')}"`,
      r.sample_size||'', r.effect_size||'', r.quality||'', `"${(r.key_quote||'').replace(/"/g,'""')}"`
    ].join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'evidence-table.csv'; a.click();
  };

  const handleExportDocx = () => {
    if (!result) return;
    const content = `# Literature Review: ${result.plan.topic}\n\n${result.synthesis}\n\n---\n*Generated by Quanticle Literature Review Engine*\n*Date: ${new Date(result.provenance.date).toLocaleDateString()}*\n*Sources consulted: ${result.provenance.sources_consulted}, accepted: ${result.provenance.sources_accepted}*`;
    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `literature-review-${result.plan.topic.toLowerCase().replace(/\s+/g, "-").slice(0, 30)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getPipelineStatus = () => {
    switch (step) {
      case "planning": return { label: "Planning review scope...", icon: <Search className="w-4 h-4 animate-pulse" />, color: "text-nt-primary" };
      case "searching": return { label: "Searching PubMed databases...", icon: <FileText className="w-4 h-4 animate-pulse" />, color: "text-[#c4b5fd]" };
      case "synthesizing": return { label: "Synthesizing evidence...", icon: <Sparkles className="w-4 h-4 animate-pulse" />, color: "text-[#a3e635]" };
      case "verifying": return { label: "Verifying claims...", icon: <CheckCircle className="w-4 h-4 animate-pulse" />, color: "text-[#8b5cf6]" };
      case "done": return { label: "Review complete", icon: <CheckCircle className="w-4 h-4" />, color: "text-[#8b5cf6]" };
      case "error": return { label: "Review failed", icon: <AlertTriangle className="w-4 h-4" />, color: "text-rose-400" };
      default: return { label: "Ready", icon: null, color: "" };
    }
  };

  const pipelineStatus = getPipelineStatus();

  const getVerdictBadge = (verdict: string) => {
    switch (verdict) {
      case "supported": return <span className="text-[13px] px-1.5 py-0.5 bg-emerald-900/40 text-emerald-400 border border-emerald-700/50 font-mono">Supported</span>;
      case "unsupported": return <span className="text-[13px] px-1.5 py-0.5 bg-rose-900/40 text-rose-400 border border-rose-700/50 font-mono">Unsupported</span>;
      case "inferred": return <span className="text-[13px] px-1.5 py-0.5 bg-amber-900/40 text-amber-400 border border-amber-700/50 font-mono">Inferred</span>;
      default: return <span className="text-[13px] px-1.5 py-0.5 bg-nt-border text-nt-text-muted font-mono">{verdict}</span>;
    }
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Console header — brass corner brackets instead of a generic card */}
      <div className="relative border border-nt-border bg-nt-surface px-6 py-5">
        <span className="absolute -top-px -left-px w-3 h-3 border-t-2 border-l-2 border-[#c4b5fd]" />
        <span className="absolute -top-px -right-px w-3 h-3 border-t-2 border-r-2 border-[#c4b5fd]" />
        <span className="absolute -bottom-px -left-px w-3 h-3 border-b-2 border-l-2 border-[#c4b5fd]" />
        <span className="absolute -bottom-px -right-px w-3 h-3 border-b-2 border-r-2 border-[#c4b5fd]" />
        <p className="text-[13px] font-mono font-bold tracking-widest text-[#c4b5fd] flex items-center gap-1.5 mb-1.5">
          <BookOpen className="w-3 h-3" /> Module — Literature Review
        </p>
        <h2 className="text-2xl font-black text-nt-text font-display tracking-tight">Chart Table</h2>
        <p className="text-nt-text-sec text-sm mt-1 leading-relaxed max-w-2xl">
          Systematic review pipeline — Plan → Search → Synthesize → Verify → Deliver.
        </p>
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="space-y-4 bg-nt-surface border border-nt-border p-5">
        <div className="space-y-2">
          <label className="text-[13px] font-bold text-nt-text-muted font-mono tracking-wider">Research Topic or Question</label>
          <textarea
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g., The role of gut microbiota in Alzheimer's disease progression"
            className="w-full bg-nt-bg border border-nt-border px-4 py-3 text-sm text-white placeholder-nt-text-muted focus:border-nt-primary focus:outline-none font-mono min-h-[80px] resize-y"
            disabled={step !== "idle" && step !== "error"}
          />
        </div>

        <div className="space-y-2">
          <label className="text-[13px] font-bold text-nt-text-muted font-mono tracking-wider">
            PICO Framework (optional, from Systematic Assistant)
          </label>
          <textarea
            value={picoJson}
            onChange={(e) => setPicoJson(e.target.value)}
            placeholder='{"population": "...", "intervention": "...", "comparison": "...", "outcome": "..."}'
            className="w-full bg-nt-bg border border-nt-border px-4 py-2 text-[14px] text-white placeholder-nt-text-muted focus:border-nt-primary focus:outline-none font-mono min-h-[60px] resize-y"
            disabled={step !== "idle" && step !== "error"}
          />
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={!topic.trim() || (step !== "idle" && step !== "error")}
            className="px-5 py-2.5 bg-nt-primary text-black font-black text-sm font-mono tracking-wider hover:bg-nt-secondary transition-all disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-2"
          >
            <Search className="w-3.5 h-3.5" /> Run Literature Review
          </button>
          {result && (
            <button
              type="button"
              onClick={handleExportDocx}
              className="px-4 py-2.5 border border-nt-border text-nt-text-sec hover:text-white hover:border-nt-primary text-sm font-mono tracking-wider transition-all flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5" /> Export as MD
            </button>
          )}
        </div>
      </form>

      {/* Pipeline Status */}
      {step !== "idle" && step !== "done" && step !== "error" && (
        <div className="bg-nt-surface border border-nt-border p-4 flex items-center gap-3">
          {pipelineStatus.icon}
          <span className={`text-sm font-mono font-bold ${pipelineStatus.color}`}>{pipelineStatus.label}</span>
          <SonarLoader />
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="p-4 bg-rose-950/30 border border-rose-500/30 text-rose-300 text-sm font-mono">
          <AlertTriangle className="w-4 h-4 inline mr-2" />{error}
        </div>
      )}


          {/* Channel selector — square segmented control, not a rounded pill tab bar */}
          <div className="flex gap-0 border border-nt-border mb-4">
            {(['synthesis', 'evidence_table', 'papers'] as const).map((tab, i) => (
              <button key={tab} onClick={() => setActiveLitTab(tab)}
                className={`flex-1 py-2 text-[13px] font-mono font-bold tracking-widest transition-all cursor-pointer ${i > 0 ? 'border-l border-nt-border' : ''} ${
                  activeLitTab === tab ? 'bg-nt-primary text-black' : 'bg-nt-surface text-nt-text-muted hover:text-nt-text'
                }`}>
                {tab === 'synthesis' ? 'Synthesis' : tab === 'evidence_table' ? 'Evidence Table' : 'Sources'}
              </button>
            ))}
          </div>

          {activeLitTab === 'evidence_table' && extractionLoading && (
            <div className="flex items-center gap-2 text-base text-nt-text-muted p-4 bg-nt-surface border border-nt-border">
              <RefreshCw className="w-4 h-4 animate-spin text-nt-primary" />
              Extracting data from {result.papers.length} papers...
            </div>
          )}

          {activeLitTab === 'evidence_table' && extractionTable && extractionTable.length > 0 && (
            <div className="bg-nt-surface border border-nt-border p-4 space-y-3">
              <div className="flex gap-2 mb-2 flex-wrap items-center">
                {['All', 'RCT', 'Cohort', 'In vitro', 'In vivo', 'Review', 'Meta-analysis'].map(filter => (
                  <button key={filter} onClick={() => setTableFilter(filter)}
                    className={`text-[13px] px-2.5 py-1 border font-mono tracking-wide transition-colors cursor-pointer ${
                      tableFilter === filter ? 'bg-nt-primary text-black border-nt-primary' : 'border-nt-border text-nt-text-muted hover:border-nt-primary hover:text-nt-text'
                    }`}>{filter}</button>
                ))}
                <button onClick={exportTableCSV} className="ml-auto text-[13px] text-nt-primary hover:underline flex items-center gap-1 font-mono tracking-wide">
                  <Download className="w-3 h-3" /> Export CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-nt-border">
                      {['Paper','Design','Population','Intervention','Outcome','N','Effect','Quality'].map(col => (
                        <th key={col} className="text-left py-2 px-2 text-[12px] font-mono text-nt-text-muted tracking-widest whitespace-nowrap">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTableRows.map((row, i) => (
                      <tr key={row.pmid || i} className={`border-b border-nt-border hover:bg-nt-elevated/40 ${i % 2 === 0 ? '' : 'bg-nt-bg/30'}`}>
                        <td className="py-2 px-2 max-w-[160px]">
                          <a href={`https://pubmed.ncbi.nlm.nih.gov/${row.pmid}/`} target="_blank" rel="noopener noreferrer"
                             className="text-nt-primary hover:underline line-clamp-2 text-[13px]">{row.title}</a>
                          <span className="text-nt-text-muted text-[12px] block">{row.authors} · {row.year}</span>
                        </td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          <span className="bg-nt-elevated text-nt-text-sec text-[12px] px-1.5 py-0.5 font-mono border border-nt-border">{row.study_design}</span>
                        </td>
                        <td className="py-2 px-2 text-nt-text-sec max-w-[120px] text-[13px]"><span className="line-clamp-2">{row.population}</span></td>
                        <td className="py-2 px-2 text-nt-text-sec max-w-[120px] text-[13px]"><span className="line-clamp-2">{row.intervention}</span></td>
                        <td className="py-2 px-2 text-nt-text-sec max-w-[120px] text-[13px]"><span className="line-clamp-2">{row.outcome}</span></td>
                        <td className="py-2 px-2 text-nt-text-muted text-[13px] font-mono">{row.sample_size}</td>
                        <td className="py-2 px-2 text-nt-text font-medium text-[13px]">{row.effect_size}</td>
                        <td className="py-2 px-2">
                          <span className={`text-[12px] font-mono px-1.5 py-0.5 border ${
                            row.quality === 'high' ? 'bg-emerald-900/30 text-emerald-400 border-emerald-700/40' :
                            row.quality === 'medium' ? 'bg-amber-900/30 text-amber-400 border-amber-700/40' :
                            'bg-red-900/30 text-red-400 border-red-700/40'
                          }`}>{row.quality}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeLitTab === 'evidence_table' && !extractionTable && !extractionLoading && result?.papers?.length > 0 && (
            <div className="bg-nt-surface border border-nt-border p-6 text-center">
              <button onClick={handleExtractTable}
                className="flex items-center gap-2 text-base bg-nt-elevated border border-nt-border hover:border-nt-primary text-nt-text px-4 py-2.5 transition-colors mx-auto font-mono tracking-wide text-sm cursor-pointer">
                <BookOpen className="w-4 h-4 text-nt-primary" />
                Extract Evidence Table from {result.papers.length} papers
              </button>
            </div>
          )}

      {activeLitTab !== "evidence_table" && result && (
        <div className="space-y-4">
          {/* Plan Section */}
          <div className="bg-nt-surface border border-nt-border">
            <button
              onClick={() => toggleSection("plan")}
              className="w-full flex items-center justify-between p-4 hover:bg-nt-bg/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-nt-primary" />
                <span className="text-sm font-bold text-white font-mono tracking-wider">Review Plan</span>
                <span className="text-[13px] text-nt-text-muted font-mono">({(result.plan.key_questions || []).length} questions)</span>
              </div>
              {expandedSections.plan ? <ChevronDown className="w-4 h-4 text-nt-text-muted" /> : <ChevronRight className="w-4 h-4 text-nt-text-muted" />}
            </button>
            {expandedSections.plan && (
              <div className="px-4 pb-4 space-y-3 border-t border-nt-border pt-3">
                <p className="text-sm text-nt-text font-mono"><span className="text-nt-text-muted">Topic:</span> {result.plan.topic}</p>
                {result.plan.time_period && (
                  <p className="text-sm text-nt-text font-mono"><span className="text-nt-text-muted">Time period:</span> {result.plan.time_period}</p>
                )}
                <div>
                  <p className="text-[13px] text-nt-text-muted font-mono tracking-wider mb-1">Key Questions</p>
                  <ul className="space-y-1">
                    {(result.plan.key_questions || []).map((q, i) => (
                      <li key={i} className="text-[14px] text-nt-text font-mono flex items-start gap-2">
                        <span className="text-nt-primary mt-0.5">◆</span> {q}
                      </li>
                    ))}
                  </ul>
                </div>
                {result.plan.expected_themes && result.plan.expected_themes.length > 0 && (
                  <div>
                    <p className="text-[13px] text-nt-text-muted font-mono tracking-wider mb-1">Expected Themes</p>
                    <div className="flex flex-wrap gap-1.5">
                      {result.plan.expected_themes.map((theme, i) => (
                        <span key={i} className="text-[13px] px-2 py-0.5 bg-[#c4b5fd]/10 border border-[#c4b5fd]/30 text-[#c4b5fd] font-mono">{theme}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Synthesis Section */}
          <div className="bg-nt-surface border border-nt-border">
            <button
              onClick={() => toggleSection("synthesis")}
              className="w-full flex items-center justify-between p-4 hover:bg-nt-bg/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#a3e635]" />
                <span className="text-sm font-bold text-white font-mono tracking-wider">Synthesis</span>
                {result.papers_included > 0 && (
                  <span className="text-[13px] text-nt-text-muted font-mono">({result.papers_included} papers included)</span>
                )}
              </div>
              {expandedSections.synthesis ? <ChevronDown className="w-4 h-4 text-nt-text-muted" /> : <ChevronRight className="w-4 h-4 text-nt-text-muted" />}
            </button>
            {expandedSections.synthesis && (
              <div className="px-4 pb-4 border-t border-nt-border pt-3">
                <div className="prose prose-invert prose-xs max-w-none text-sm text-nt-text leading-relaxed whitespace-pre-wrap font-mono">
                  {result.synthesis}
                </div>
                <CitationStrip citations={(result as any)?.citations} />
                {(result as any)?.follow_up_questions?.length > 0 && (
                  <FollowUpChips
                    questions={(result as any).follow_up_questions}
                    onAsk={(q) => window.dispatchEvent(new CustomEvent('helix-prefill', { detail: { question: q } }))}
                  />
                )}
              </div>
            )}
          </div>

          {/* Papers Section */}
          <div className="bg-nt-surface border border-nt-border">
            <button
              onClick={() => toggleSection("papers")}
              className="w-full flex items-center justify-between p-4 hover:bg-nt-bg/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <ExternalLink className="w-4 h-4 text-[#c4b5fd]" />
                <span className="text-sm font-bold text-white font-mono tracking-wider">Sources</span>
                <span className="text-[13px] text-nt-text-muted font-mono">({result.papers?.length || 0} papers)</span>
              </div>
              {expandedSections.papers ? <ChevronDown className="w-4 h-4 text-nt-text-muted" /> : <ChevronRight className="w-4 h-4 text-nt-text-muted" />}
            </button>
            {expandedSections.papers && (
              <div className="px-4 pb-4 border-t border-nt-border pt-3 space-y-2">
                {(result.papers || []).map((paper) => (
                  <div key={paper.id} className="p-3 bg-nt-bg border border-nt-border hover:border-[#c4b5fd]/30 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-bold text-white font-mono leading-tight truncate">{paper.title}</p>
                        <p className="text-[13px] text-nt-text-muted mt-0.5">{paper.authors} ({paper.year})</p>
                        <p className="text-[12px] text-[#c4b5fd] italic">{paper.journal}</p>
                      </div>
                      <a
                        href={`https://pubmed.ncbi.nlm.nih.gov/${paper.id}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[13px] text-nt-primary hover:text-nt-primary/80 font-mono flex items-center gap-1 shrink-0"
                      >
                        PMID {paper.id} <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    {paper.abstract && paper.abstract !== "No abstract available." && (
                      <p className="text-[13px] text-nt-text-sec mt-2 line-clamp-2 leading-relaxed">{paper.abstract}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Verification Section */}
          {result.verified_claims && result.verified_claims.length > 0 && (
            <div className="bg-nt-surface border border-nt-border">
              <button
                onClick={() => toggleSection("verification")}
                className="w-full flex items-center justify-between p-4 hover:bg-nt-bg/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-[#8b5cf6]" />
                  <span className="text-sm font-bold text-white font-mono tracking-wider">Verification</span>
                  <span className="text-[13px] text-nt-text-muted font-mono">({result.verified_claims.length} claims)</span>
                </div>
                {expandedSections.verification ? <ChevronDown className="w-4 h-4 text-nt-text-muted" /> : <ChevronRight className="w-4 h-4 text-nt-text-muted" />}
              </button>
              {expandedSections.verification && (
                <div className="px-4 pb-4 border-t border-nt-border pt-3 space-y-2">
                  {result.verified_claims.map((vc, i) => (
                    <div key={i} className="p-3 bg-nt-bg border border-nt-border flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] text-nt-text font-mono">{vc.claim}</p>
                        {vc.note && <p className="text-[13px] text-nt-text-muted mt-1 italic">{vc.note}</p>}
                        {vc.supporting_pmid && (
                          <a
                            href={`https://pubmed.ncbi.nlm.nih.gov/${vc.supporting_pmid}/`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[13px] text-nt-primary hover:text-nt-primary/80 font-mono inline-flex items-center gap-1 mt-1"
                          >
                            PMID {vc.supporting_pmid} <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      {getVerdictBadge(vc.verdict)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Provenance */}
          <div className="bg-nt-surface border border-nt-border">
            <button
              onClick={() => toggleSection("provenance")}
              className="w-full flex items-center justify-between p-4 hover:bg-nt-bg/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-nt-text-muted" />
                <span className="text-sm font-bold text-white font-mono tracking-wider">Provenance</span>
              </div>
              {expandedSections.provenance ? <ChevronDown className="w-4 h-4 text-nt-text-muted" /> : <ChevronRight className="w-4 h-4 text-nt-text-muted" />}
            </button>
            {expandedSections.provenance && (
              <div className="px-4 pb-4 border-t border-nt-border pt-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[14px] font-mono">
                  <div className="p-2 bg-nt-bg border border-nt-border">
                    <span className="text-nt-text-muted">Pipeline</span>
                    <p className="text-white mt-0.5">{result.provenance.pipeline}</p>
                  </div>
                  <div className="p-2 bg-nt-bg border border-nt-border">
                    <span className="text-nt-text-muted">Status</span>
                    <p className={`mt-0.5 ${result.provenance.verification_status === "PASS" ? "text-[#8b5cf6]" : "text-amber-400"}`}>{result.provenance.verification_status}</p>
                  </div>
                  <div className="p-2 bg-nt-bg border border-nt-border">
                    <span className="text-nt-text-muted">Sources consulted</span>
                    <p className="text-white mt-0.5">{result.provenance.sources_consulted}</p>
                  </div>
                  <div className="p-2 bg-nt-bg border border-nt-border">
                    <span className="text-nt-text-muted">Sources accepted</span>
                    <p className="text-white mt-0.5">{result.provenance.sources_accepted}</p>
                  </div>
                  <div className="p-2 bg-nt-bg border border-nt-border">
                    <span className="text-nt-text-muted">Sources rejected</span>
                    <p className="text-white mt-0.5">{result.provenance.sources_rejected}</p>
                  </div>
                  <div className="p-2 bg-nt-bg border border-nt-border">
                    <span className="text-nt-text-muted">Date</span>
                    <p className="text-white mt-0.5">{new Date(result.provenance.date).toLocaleDateString()}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
