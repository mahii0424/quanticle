import React, { useState } from "react";
import MarkdownRenderer from "./MarkdownRenderer";
import { Sparkles, FileText, Download, Copy, RefreshCw, AlertCircle, HelpCircle, Layers, ShieldCheck, FlaskConical, Search, ListPlus } from "lucide-react";
import { Paper } from "../types";
import VerifiedOutput from "./VerifiedOutput";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";

interface SynthesisEngineProps {
  papers: Paper[];
  onSelectTab?: (tab: string) => void;
}

export default function SynthesisEngine({ papers, onSelectTab }: SynthesisEngineProps) {
  const { accessToken } = useAuth();
  const [loading, setLoading] = useState(false);
  const [synthesisMarkdown, setSynthesisMarkdown] = useState("");
  const [errorStatus, setErrorStatus] = useState<string | null>(null);
  const [copiedStatus, setCopiedStatus] = useState(false);
  const [analysisMode, setAnalysisMode] = useState<"standard" | "verified">("standard");
  const [gapTopic, setGapTopic] = useState<string>("");

  const handleSynthesize = async () => {
    if (papers.length === 0) {
      setErrorStatus("At least one paper is required inside the database to compile a synthesized literature review.");
      return;
    }
    setLoading(true);
    setErrorStatus(null);
    setSynthesisMarkdown("");
    try {
      const result = await fetchWithErrorHandling<{ reviewMarkdown: string }>("/api/ai/synthesis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ papers }),
      }, accessToken);
      if (!result.success) {
        throw new Error(result.userMessage);
      }
      setSynthesisMarkdown(result.data.reviewMarkdown || "");
      // Extract a gap topic from the synthesis for next-step suggestions
      const topicMatch = result.data.reviewMarkdown?.match(/gap|future|unexplored|unclear|needs\s+study|inconclusive/i);
      if (topicMatch) {
        const lines = result.data.reviewMarkdown.split('\n').filter((l: string) => /gap|future|unexplored|unclear|need/i.test(l));
        setGapTopic(lines.length > 0 ? lines[0].replace(/^#+\s*/, '').substring(0, 100) : "this research gap");
      } else {
        setGapTopic("this research gap");
      }
    } catch (err: any) {
      console.error(err);
      setErrorStatus(err.message || "Failed to generate literature synthesis review. Please check your network connection or try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!synthesisMarkdown) return;
    navigator.clipboard.writeText(synthesisMarkdown);
    setCopiedStatus(true);
    setTimeout(() => setCopiedStatus(false), 2000);
  };

  const handleDownload = () => {
    if (!synthesisMarkdown) return;
    const blob = new Blob([synthesisMarkdown], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "literature_review_synthesis_report.md";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="space-y-6">
      <div className="p-6 bg-slate-900/50 border border-slate-800 rounded-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-teal-400" />
            AI Literature Review Synthesis Engine
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Auto-generate professional, cohesive literature reviews summarizing major trends, active conflicts, and scientific gaps based on all papers uploaded to this project.
          </p>
        </div>

      </div>

      {/* Next-step suggestion buttons after a gap is found */}
      {synthesisMarkdown && gapTopic && (
        <div className="bg-[#071420] border-2 border-[#1A3347] border-l-4 border-l-[#C8963E] p-4 flex items-center flex-wrap gap-3 text-xs">
          <span className="text-[#C8963E] font-bold font-mono text-[9px] uppercase tracking-wider">
            Based on this gap, here's what to do next:
          </span>
          <button onClick={() => onSelectTab && onSelectTab("experimental_design")} className="px-2.5 py-1.5 bg-[#0C1F30] border border-[#1A3347] hover:border-nt-primary text-nt-primary text-[9px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1">
            <FlaskConical className="w-3 h-3" /> Design an experiment
          </button>
          <button onClick={() => onSelectTab && onSelectTab("systematic")} className="px-2.5 py-1.5 bg-[#0C1F30] border border-[#1A3347] hover:border-nt-primary text-nt-primary text-[9px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1">
            <Search className="w-3 h-3" /> Search for more papers
          </button>
          <button onClick={() => onSelectTab && onSelectTab("protocols")} className="px-2.5 py-1.5 bg-[#0C1F30] border border-[#1A3347] hover:border-nt-primary text-nt-primary text-[9px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1">
            <ListPlus className="w-3 h-3" /> Write a protocol
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-semibold text-sm text-slate-200">
              Project Paper Pool
            </h3>
            <p className="text-slate-400 text-xs">
              The synthesis engine compiles the abstracts, metadata, and 6-cell matrices of the following registered papers:
            </p>

            <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
              {papers.map((p, i) => (
                <div key={p.id} className="p-3 bg-slate-950 border border-slate-850 rounded-lg space-y-1.5 text-left text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="w-4 h-4 bg-teal-500/10 text-teal-400 border border-teal-500/20 text-[9px] flex items-center justify-center font-bold font-mono rounded">
                      {i + 1}
                    </span>
                    <h4 className="font-bold text-slate-200 line-clamp-1">{p.title}</h4>
                  </div>
                  <p className="text-[10px] text-slate-500 font-mono italic truncate">{p.authors} ({p.year})</p>
                  <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed">{p.abstract}</p>
                </div>
              ))}
              {papers.length === 0 && (
                <div className="text-center py-6 text-slate-600 text-xs border border-dashed border-slate-800 rounded-xl">
                  No references registered yet. Use the "Papers Management" tab to log bibliography items.
                </div>
              )}
            </div>

            <button
              id="ai-run-synthesis-btn"
              onClick={handleSynthesize}
              disabled={loading || papers.length === 0}
              className="w-full py-2.5 px-4 bg-teal-500 hover:bg-teal-400 hover:shadow-lg disabled:opacity-40 text-slate-950 font-bold rounded-lg text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shadow"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Synthesizing Studies...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Consolidated Literature Review
                </>
              )}
            </button>
          </div>

          {errorStatus && (
            <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl flex items-start gap-2.5 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <p>{errorStatus}</p>
            </div>
          )}
        </div>

        <div className="lg:col-span-8">
          {synthesisMarkdown ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl flex flex-col h-full min-h-[500px]">
              <div className="bg-slate-950 p-4 border-b border-slate-850 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                  <span className="text-[10px] uppercase font-mono tracking-wider font-extrabold text-teal-400 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    AI Generated Review
                  </span>
                  
                  {/* Mode Toggles */}
                  <div className="flex items-center gap-1 bg-slate-900 p-0.5 border border-slate-800 select-none">
                    <button
                      type="button"
                      onClick={() => setAnalysisMode("standard")}
                      className={`px-2.5 py-1 text-[9px] font-mono uppercase font-black transition-all cursor-pointer ${
                        analysisMode === "standard"
                          ? "bg-teal-500 text-slate-950"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Raw Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnalysisMode("verified")}
                      className={`px-2.5 py-1 text-[9px] font-mono uppercase font-black transition-all cursor-pointer flex items-center gap-1 ${
                        analysisMode === "verified"
                          ? "bg-teal-500 text-slate-950"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      PubMed Verified View
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={handleCopy}
                    className="p-1 px-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded text-xs transition-colors cursor-pointer flex items-center gap-1"
                    title="Copy to clipboard"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedStatus ? "Copied" : "Copy"}
                  </button>
                  <button
                    onClick={handleDownload}
                    className="p-1 px-2.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-teal-400 rounded text-xs transition-colors cursor-pointer flex items-center gap-1"
                    title="Download Review File"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download File
                  </button>
                </div>
              </div>

              {analysisMode === "verified" ? (
                <div className="p-1 overflow-y-auto max-h-[550px] overflow-x-hidden text-left bg-[#F4F4F0] rounded-b-xl">
                  <VerifiedOutput draftText={synthesisMarkdown} sourceTool="Synthesis Review" />
                </div>
              ) : (
                <div className="p-6 overflow-y-auto leading-relaxed markdown-body text-slate-300 font-sans text-xs max-h-[550px] overflow-x-hidden text-left">
                  <MarkdownRenderer>{synthesisMarkdown}</MarkdownRenderer>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-slate-900/40 border border-dashed border-slate-800 h-full min-h-[500px] flex flex-col items-center justify-center p-8 text-center rounded-xl">
              <Layers className="w-12 h-12 text-slate-700 animate-pulse mb-3" />
              <h4 className="text-sm font-bold text-slate-400">Review Output Blank</h4>
              <p className="text-slate-500 text-xs max-w-sm mt-1">
                Make sure you have registered reference papers in this project, then run the synthesis engine on the left to merge papers into an elegant Literature Review.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
