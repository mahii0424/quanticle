import React, { useState, useEffect, useCallback } from "react";
import { Target, TrendingUp, FileText, AlertTriangle, CheckCircle, XCircle, HelpCircle, RefreshCw, ArrowRight, Sparkles, BrainCircuit, BookOpen, ListPlus } from "lucide-react";
import { Hypothesis, HypothesisEvaluation } from "../types";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import TrustBadge from "./TrustBadge";

interface HypothesisTrackerProps {
  onSelectTab?: (tab: string) => void;
}

export default function HypothesisTracker({ onSelectTab }: HypothesisTrackerProps) {
  const { accessToken } = useAuth();
  const [hypotheses, setHypotheses] = useState<Hypothesis[]>([]);
  const [evaluations, setEvaluations] = useState<Record<string, HypothesisEvaluation[]>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newHypothesisText, setNewHypothesisText] = useState("");
  const [activeHypothesisId, setActiveHypothesisId] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationResult, setEvaluationResult] = useState<any>(null);

  // Load existing hypotheses
  const loadHypotheses = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const res = await fetchWithErrorHandling<{ hypotheses: Hypothesis[]; evaluations: Record<string, HypothesisEvaluation[]> }>(
        "/api/hypotheses", { method: "GET" }, accessToken
      );
      if (res.success) {
        setHypotheses(res.data.hypotheses || []);
        setEvaluations(res.data.evaluations || {});
        if (res.data.hypotheses?.length > 0 && !activeHypothesisId) {
          setActiveHypothesisId(res.data.hypotheses[0].id);
        }
      }
    } catch { }
    setLoading(false);
  }, [accessToken, activeHypothesisId]);

  useEffect(() => { loadHypotheses(); }, [loadHypotheses]);

  const handleRegisterHypothesis = async () => {
    if (!newHypothesisText.trim() || !accessToken) return;
    setError(null);
    try {
      const res = await fetchWithErrorHandling<{ hypothesis: Hypothesis }>("/api/hypotheses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hypothesis_text: newHypothesisText }),
      }, accessToken);
      if (res.success) {
        setHypotheses(prev => [res.data.hypothesis, ...prev]);
        setActiveHypothesisId(res.data.hypothesis.id);
        setNewHypothesisText("");
        // Auto-evaluate after registration
        handleRunEvaluation(res.data.hypothesis.id);
        window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'register_hypothesis' } }));
      } else {
        setError(res.userMessage);
      }
    } catch (err: any) {
      setError(err.message || "Failed to register hypothesis");
    }
  };

  const handleRunEvaluation = async (hypothesisId?: string) => {
    const id = hypothesisId || activeHypothesisId;
    if (!id || !accessToken) return;
    setEvaluating(true);
    setEvaluationResult(null);
    setError(null);
    try {
      const res = await fetchWithErrorHandling<any>(
        `/api/hypotheses/${id}/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      }, accessToken);
      if (res.success) {
        setEvaluationResult(res.data);
        // Refresh hypotheses to get updated confidence scores
        loadHypotheses();
        window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'evaluate_hypothesis' } }));
      } else {
        setError(res.userMessage);
      }
    } catch (err: any) {
      setError(err.message || "Evaluation failed");
    }
    setEvaluating(false);
  };

  const handleTurnIntoManuscript = () => {
    if (!activeHypothesisId || !onSelectTab) return;
    const hyp = hypotheses.find(h => h.id === activeHypothesisId);
    if (hyp) {
      // Dispatch event so ManuscriptGenerator can pre-fill without browser storage
      window.dispatchEvent(new CustomEvent('quanticle-manuscript-prefill', {
        detail: { hypothesis: hyp.hypothesis_text, confidence: hyp.confidence_score }
      }));
      onSelectTab("manuscript");
    }
  };

  const activeHyp = hypotheses.find(h => h.id === activeHypothesisId);
  const activeEvals = evaluations[activeHypothesisId || ""] || [];
  const confidenceScore = activeHyp?.confidence_score ?? 0;

  // Gauge color based on confidence
  const getGaugeColor = (score: number) => {
    if (score >= 0.5) return { text: "text-emerald-400", bg: "bg-emerald-500", border: "border-emerald-500/30", label: "Strongly Supported" };
    if (score >= 0.2) return { text: "text-teal-400", bg: "bg-teal-500", border: "border-teal-500/30", label: "Moderately Supported" };
    if (score >= -0.2) return { text: "text-amber-400", bg: "bg-amber-500", border: "border-amber-500/30", label: "Inconclusive" };
    if (score >= -0.5) return { text: "text-orange-400", bg: "bg-orange-500", border: "border-orange-500/30", label: "Weakly Refuted" };
    return { text: "text-red-400", bg: "bg-red-500", border: "border-red-500/30", label: "Strongly Refuted" };
  };

  const gaugeColor = getGaugeColor(confidenceScore);
  const gaugePercent = ((confidenceScore + 1) / 2) * 100;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="bg-[#071420] border-2 border-[#1A3347] p-6">
        <div className="flex items-center gap-3 mb-2">
          <Target className="w-6 h-6 text-[#00C2A8]" />
          <div>
            <h2 className="text-lg font-black font-display text-white uppercase tracking-tight">Hypothesis Tracker</h2>
            <p className="text-xs text-[#7BA3B8]">Register a research hypothesis and AI evaluates evidence from your logs and papers.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: Hypothesis list + registration */}
        <div className="lg:col-span-4 space-y-4">
          {/* Register new hypothesis */}
          <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-3">
            <h3 className="text-[10px] font-black font-mono uppercase tracking-widest text-[#00C2A8]">Register Hypothesis</h3>
            <textarea
              value={newHypothesisText}
              onChange={(e) => setNewHypothesisText(e.target.value)}
              placeholder='e.g. "Increasing NaCl concentration above 150mM will reduce enzyme activity by at least 40%"'
              className="w-full bg-[#020B12] border border-[#1A3347] p-3 text-xs text-white placeholder-[#3D6478] focus:border-[#00C2A8] focus:outline-none min-h-[80px] font-sans leading-relaxed"
            />
            <button
              onClick={handleRegisterHypothesis}
              disabled={!newHypothesisText.trim() || !accessToken}
              className="w-full py-2 bg-[#00C2A8] text-slate-950 font-bold text-xs font-mono uppercase tracking-wider hover:bg-[#00C2A8]/90 transition-all disabled:opacity-40 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <BrainCircuit className="w-3.5 h-3.5" />
              Register & Analyze
            </button>
            {error && (
              <div className="p-2 bg-red-900/20 border border-red-500/30 text-red-400 text-[10px] font-mono">{error}</div>
            )}
          </div>

          {/* Hypothesis list */}
          <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-3">
            <h3 className="text-[10px] font-black font-mono uppercase tracking-widest text-[#7BA3B8]">Your Hypotheses</h3>
            {loading ? (
              <div className="text-xs text-[#3D6478] font-mono animate-pulse">Loading...</div>
            ) : hypotheses.length === 0 ? (
              <div className="text-xs text-[#3D6478] font-mono">No hypotheses registered yet. Enter one above to start tracking.</div>
            ) : (
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {hypotheses.map((h) => {
                  const isActive = h.id === activeHypothesisId;
                  const statusColor = h.status === "supported" ? "text-emerald-400" : h.status === "refuted" ? "text-red-400" : "text-amber-400";
                  const statusIcon = h.status === "supported" ? <CheckCircle className="w-3 h-3" /> : h.status === "refuted" ? <XCircle className="w-3 h-3" /> : <HelpCircle className="w-3 h-3" />;
                  return (
                    <button
                      key={h.id}
                      onClick={() => { setActiveHypothesisId(h.id); setEvaluationResult(null); }}
                      className={`w-full text-left p-3 border transition-all cursor-pointer ${isActive ? "bg-[#0C1F30] border-[#00C2A8]" : "bg-[#020B12] border-[#1A3347] hover:border-[#00C2A8]/40"}`}
                    >
                      <p className="text-[11px] text-white font-medium line-clamp-2 leading-tight mb-1.5">{h.hypothesis_text}</p>
                      <div className="flex items-center justify-between text-[9px] font-mono">
                        <span className={`flex items-center gap-1 ${statusColor}`}>
                          {statusIcon}
                          {h.status.replace(/_/g, " ")}
                        </span>
                        <span className="text-[#3D6478]">{new Date(h.created_at).toLocaleDateString()}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Hypothesis detail */}
        <div className="lg:col-span-8 space-y-4">
          {!activeHyp ? (
            <div className="bg-[#071420] border-2 border-dashed border-[#1A3347] p-12 flex flex-col items-center justify-center text-center">
              <Target className="w-12 h-12 text-[#3D6478] mb-3" />
              <h3 className="text-sm font-bold text-[#7BA3B8]">Select or Register a Hypothesis</h3>
              <p className="text-xs text-[#3D6478] mt-1 max-w-md">Register a hypothesis to the left and the AI will analyze your experiment logs and saved papers for supporting and contradicting evidence.</p>
            </div>
          ) : (
            <>
              {/* Confidence Gauge */}
              <div className="bg-[#071420] border-2 border-[#1A3347] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-white font-display uppercase tracking-tight">{activeHyp.hypothesis_text}</h3>
                  <button
                    onClick={() => handleRunEvaluation()}
                    disabled={evaluating}
                    className="px-3 py-1.5 bg-[#0C1F30] border border-[#1A3347] hover:border-[#00C2A8] text-[#7BA3B8] hover:text-[#00C2A8] text-[9px] font-mono font-bold uppercase tracking-wider transition-all disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3 h-3 ${evaluating ? "animate-spin" : ""}`} />
                    {evaluating ? "Evaluating..." : "Re-evaluate"}
                  </button>
                </div>

                {/* Gauge visualization */}
                <div className="flex items-center gap-6">
                  <div className="relative w-28 h-28 flex-shrink-0">
                    <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                      <circle cx="50" cy="50" r="42" fill="none" stroke="#1A3347" strokeWidth="10" />
                      <circle
                        cx="50" cy="50" r="42"
                        fill="none"
                        stroke={confidenceScore >= 0 ? "#00C2A8" : "#EF4444"}
                        strokeWidth="10"
                        strokeDasharray={`${(gaugePercent / 100) * 263.9} 263.9`}
                        strokeLinecap="round"
                        className="transition-all duration-1000"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xl font-black text-white font-mono">{confidenceScore.toFixed(2)}</span>
                      <span className={`text-[8px] font-mono font-bold uppercase ${gaugeColor.text}`}>{gaugeColor.label}</span>
                    </div>
                  </div>
                  <div className="flex-1 space-y-2">
                    {/* Status badge */}
                    <div className={`inline-flex items-center gap-1.5 px-3 py-1 border text-[10px] font-mono font-bold uppercase ${
                      activeHyp.status === "supported" ? "bg-emerald-950/30 border-emerald-600/30 text-emerald-400" :
                      activeHyp.status === "refuted" ? "bg-red-950/30 border-red-600/30 text-red-400" :
                      "bg-amber-950/30 border-amber-600/30 text-amber-400"
                    }`}>
                      {activeHyp.status === "supported" ? <CheckCircle className="w-3.5 h-3.5" /> :
                       activeHyp.status === "refuted" ? <XCircle className="w-3.5 h-3.5" /> :
                       <HelpCircle className="w-3.5 h-3.5" />}
                      Status: {activeHyp.status.replace(/_/g, " ")}
                    </div>
                    {/* Evidence counts */}
                    <div className="flex gap-3 text-[10px] font-mono">
                      <span className="text-emerald-400 flex items-center gap-1">
                        <CheckCircle className="w-3 h-3" /> {activeEvals.filter(e => e.verdict === "supporting").length} supporting
                      </span>
                      <span className="text-red-400 flex items-center gap-1">
                        <XCircle className="w-3 h-3" /> {activeEvals.filter(e => e.verdict === "contradicting").length} contradicting
                      </span>
                      <span className="text-gray-500 flex items-center gap-1">
                        <HelpCircle className="w-3 h-3" /> {activeEvals.filter(e => e.verdict === "neutral").length} neutral
                      </span>
                    </div>
                    {/* Turn into Manuscript button */}
                    {onSelectTab && activeHyp.status !== "in_progress" && (
                      <button
                        onClick={handleTurnIntoManuscript}
                        className="px-3 py-1 bg-[#C8963E]/20 border border-[#C8963E]/40 text-[#C8963E] hover:bg-[#C8963E]/30 transition-all text-[9px] font-mono font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1.5"
                      >
                        <FileText className="w-3 h-3" /> Turn into Manuscript Section
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* TrustBadge for evaluation result */}
              {evaluationResult && (
                <div className="bg-[#071420] border-2 border-[#1A3347] p-4">
                  <TrustBadge
                    level={activeHyp.status === "supported" ? "verified" : activeHyp.status === "refuted" ? "low" : "partial"}
                    verifiedCount={activeEvals.filter(e => e.verdict === "supporting").length}
                    totalCount={Math.max(1, activeEvals.length)}
                    pmids={evaluationResult.pmid_citations || []}
                    tooltip={evaluationResult.summary || "AI evaluated your logs and papers against this hypothesis"}
                  />
                </div>
              )}

              {/* Evaluation summary */}
              {evaluationResult && evaluationResult.summary && (
                <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-3">
                  <h4 className="text-[10px] font-black font-mono uppercase tracking-widest text-[#C8963E] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> AI Evaluation Summary
                  </h4>
                  <p className="text-sm text-[#E8F4F8] leading-relaxed font-sans">{evaluationResult.summary}</p>
                </div>
              )}

              {/* Evidence Timeline */}
              <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4">
                <h4 className="text-[10px] font-black font-mono uppercase tracking-widest text-[#7BA3B8] flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" /> Evidence Timeline ({activeEvals.length} items)
                </h4>

                {activeEvals.length === 0 && (
                  <div className="text-xs text-[#3D6478] font-mono">No evidence evaluated yet. Click "Re-evaluate" to analyze your logs and papers.</div>
                )}

                <div className="space-y-2 max-h-[350px] overflow-y-auto">
                  {[...activeEvals].reverse().map((evalItem) => {
                    const vColor = evalItem.verdict === "supporting" ? "border-emerald-500/30 bg-emerald-950/20" :
                      evalItem.verdict === "contradicting" ? "border-red-500/30 bg-red-950/20" :
                      "border-gray-500/30 bg-gray-950/20";
                    const vIcon = evalItem.verdict === "supporting" ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> :
                      evalItem.verdict === "contradicting" ? <XCircle className="w-3.5 h-3.5 text-red-400" /> :
                      <HelpCircle className="w-3.5 h-3.5 text-gray-400" />;

                    return (
                      <div key={evalItem.id} className={`flex items-start gap-3 p-3 border-l-4 ${vColor}`}>
                        <div className="mt-0.5">{vIcon}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 text-[10px] font-mono">
                            <span className={`font-bold uppercase ${
                              evalItem.verdict === "supporting" ? "text-emerald-400" :
                              evalItem.verdict === "contradicting" ? "text-red-400" : "text-gray-400"
                            }`}>
                              {evalItem.verdict}
                            </span>
                            <span className="text-[#3D6478]">· {evalItem.evidence_type === "log" ? "📋 Log" : "📄 Paper"}</span>
                            <span className="text-[#3D6478]">· {new Date(evalItem.created_at).toLocaleDateString()}</span>
                          </div>
                          <p className="text-xs text-[#E8F4F8] mt-0.5 line-clamp-2">{evalItem.evidence_title}</p>
                          {evalItem.explanation && (
                            <p className="text-[10px] text-[#7BA3B8] mt-0.5 italic line-clamp-2">{evalItem.explanation}</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Recommended next steps */}
              {evaluationResult && evaluationResult.gaps && evaluationResult.gaps.length > 0 && (
                <div className="bg-[#071420] border-2 border-[#1A3347] border-l-4 border-l-[#C8963E] p-5 space-y-3">
                  <h4 className="text-[10px] font-black font-mono uppercase tracking-widest text-[#C8963E]">What's Missing</h4>
                  <ul className="space-y-1.5">
                    {evaluationResult.gaps.map((gap: string, i: number) => (
                      <li key={i} className="text-xs text-[#E8F4F8] flex items-start gap-2">
                        <span className="text-[#C8963E] mt-0.5">→</span>
                        {gap}
                      </li>
                    ))}
                  </ul>
                  {evaluationResult.recommended_next_experiment && (
                    <div className="flex items-center gap-3 pt-2 border-t border-[#1A3347]">
                      <span className="text-[9px] font-mono font-bold text-[#00C2A8] uppercase tracking-wider">Next experiment:</span>
                      <span className="text-xs text-[#E8F4F8] flex-1">{evaluationResult.recommended_next_experiment}</span>
                      {onSelectTab && (
                        <button onClick={() => onSelectTab("protocols")} className="px-2.5 py-1.5 bg-[#00C2A8]/20 border border-[#00C2A8]/40 text-[#00C2A8] hover:bg-[#00C2A8]/30 text-[9px] font-mono font-bold uppercase transition-all cursor-pointer flex items-center gap-1">
                          <ListPlus className="w-3 h-3" /> Create Protocol
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
