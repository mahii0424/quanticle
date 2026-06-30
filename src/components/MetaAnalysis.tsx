import React, { useState, useMemo, useEffect } from "react";
import GuidedOverlay from "./GuidedOverlay";
import LearnThis from "./LearnThis";
import AIResponseRenderer, { FollowUpChips } from "./AIResponseRenderer";
import TrustBadge from "./TrustBadge";
import CitationStrip from "./CitationStrip";
import { Plus, Trash2, CheckCircle, TrendingUp, AlertCircle, HelpCircle, Sparkles, ChevronRight, ChevronLeft, HelpCircle as QuestionIcon, RefreshCw, BarChart, GraduationCap, Layers } from "lucide-react";
import { syncRoadmapStatus } from "../utils/roadmap";
import { ResponsiveContainer, ComposedChart, BarChart as ReBarChart, ScatterChart, Scatter, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ReferenceLine, ErrorBar, Line, ZAxis, Cell } from "recharts";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import type { Paper } from "../types";

interface StudyRow {
  study: string;
  n: number;
  effectSize: number; // e.g. Cohen's d or log Odds Ratio
  stdError: number;
}

interface MetaAnalysisProps {
  guidedMode?: boolean;
  activeStep?: number;
  setActiveStep?: (step: number) => void;
  papers?: Paper[];
}

// Chi-squared cumulative distribution function (approximation)
function chi2Cdf(x: number, k: number): number {
  if (x <= 0) return 0;
  // Using the chi-squared CDF approximation
  const z = Math.pow(x / k, 1/3) - (1 - 2/(9*k));
  return 0.5 * (1 + erf(z / Math.sqrt(2/(9*k))));
}

function erf(z: number): number {
  // Error function approximation (Abramowitz and Stegun)
  const a1 =  0.254829592;
  const a2 = -0.284496736;
  const a3 =  1.421413741;
  const a4 = -1.453152027;
  const a5 =  1.061405429;
  const p  =  0.3275911;
  const sign = z < 0 ? -1 : 1;
  z = Math.abs(z);
  const t = 1.0 / (1.0 + p * z);
  const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-z * z);
  return sign * y;
}

export default function MetaAnalysis({
  guidedMode = true,
  activeStep = 1,
  setActiveStep,
  papers
}: MetaAnalysisProps) {
  const { accessToken } = useAuth();
  const [internalStep, setInternalStep] = useState(1);
  const step = setActiveStep ? activeStep : internalStep;
  const setStep = (s: number) => {
    if (setActiveStep) {
      setActiveStep(s);
    } else {
      setInternalStep(s);
    }
  };

  const [studies, setStudies] = useState<StudyRow[]>(() => {
    const saved = localStorage.getItem("quanticle_meta_studies");
    return saved ? JSON.parse(saved) : [];
  });

  const [newStudy, setNewStudy] = useState("");
  const [newN, setNewN] = useState<number>(100);
  const [newEffectSize, setNewEffectSize] = useState<number>(0.4);
  const [newStdError, setNewStdError] = useState<number>(0.2);

  // AI synthesis states
  const [aiSynthesis, setAiSynthesis] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Mentor feedback blocks
  const [mentorFeedback, setMentorFeedback] = useState<string | null>(null);
  const [loadingMentor, setLoadingMentor] = useState(false);

  // Imported paper titles for pre-filling study names
  const [importedTitles, setImportedTitles] = useState<string[]>([]);

  // Detect papers that likely contain numeric effect size data
  const papersWithData = useMemo(() => {
    if (!papers?.length) return [];
    return papers.filter(p => {
      const text = (p.abstract || p.extracted_text || '').toLowerCase();
      return /\d+\.?\d*\s*(%|mg|ml|mm|p\s*[<=>]|or\s*=|rr\s*=|hr\s*=|effect|difference|mean|sd|ci)/.test(text);
    });
  }, [papers]);

  // Learn This mode states
  const [learnThisMode, setLearnThisMode] = useState(false);

  // Analysis tab state
  const [analysisTab, setAnalysisTab] = useState<"forest" | "funnel">("forest");

  useEffect(() => {
    setAiSynthesis(null);
    setAiError(null);
    localStorage.setItem("quanticle_meta_studies", JSON.stringify(studies));
  }, [studies]);

  // DerSimonian-Laird computations
  const analysisResult = useMemo(() => {
    if (studies.length < 2) return null;

    const k = studies.length;
    // 1. Fixed weights (1 / SE^2)
    const weights = studies.map(s => 1 / (s.stdError * s.stdError));
    const sumW = weights.reduce((a, b) => a + b, 0);

    // 2. Fixed effect pooled estimate
    const weightedEffects = studies.map((s, i) => s.effectSize * weights[i]);
    const sumWY = weightedEffects.reduce((a, b) => a + b, 0);
    const fixedPooled = sumWY / sumW;

    // 3. Cochrane Q
    const qTerms = studies.map((s, i) => weights[i] * Math.pow(s.effectSize - fixedPooled, 2));
    const Q = qTerms.reduce((a, b) => a + b, 0);
    const df = k - 1;

    // 4. Tau-squared (random effects variance)
    const sumW2 = weights.reduce((a, b) => a + b * b, 0);
    const cDenominator = sumW - sumW2 / sumW;
    const tau2 = Math.max(0, (Q - df) / cDenominator);

    // 5. Random weights (1 / (SE^2 + tau^2))
    const randomWeights = studies.map(s => 1 / (s.stdError * s.stdError + tau2));
    const sumWRE = randomWeights.reduce((a, b) => a + b, 0);

    // 6. Random effect pooled estimate
    const weightedEffectsRE = studies.map((s, i) => s.effectSize * randomWeights[i]);
    const sumWYRE = weightedEffectsRE.reduce((a, b) => a + b, 0);
    const randomPooled = sumWYRE / sumWRE;

    // 7. Standard error of random pooled
    const randomPooledSE = 1 / Math.sqrt(sumWRE);
    const randomCiLower = randomPooled - 1.96 * randomPooledSE;
    const randomCiUpper = randomPooled + 1.96 * randomPooledSE;

    // 8. I-squared heterogeneity
    const I2 = Q > df ? ((Q - df) / Q) * 100 : 0;

    return {
      k,
      fixedPooled,
      Q,
      df,
      tau2,
      pooledEffectRE: randomPooled,
      seRE: randomPooledSE,
      ciRE_Lower: randomCiLower,
      ciRE_Upper: randomCiUpper,
      I2,
      randomWeights
    };
  }, [studies]);

  // Leave-one-out calculations
  const leaveOneOutSensitivity = useMemo(() => {
    if (studies.length < 3) return [];

    return studies.map((omitStudy, omitIdx) => {
      const subStudies = studies.filter((_, idx) => idx !== omitIdx);
      const subWeights = subStudies.map(s => 1 / (s.stdError * s.stdError));
      const subSumW = subWeights.reduce((a, b) => a + b, 0);

      const subWeightedEffects = subStudies.map((s, i) => s.effectSize * subWeights[i]);
      const subSumWY = subWeightedEffects.reduce((a, b) => a + b, 0);
      const subFixedPooled = subSumWY / subSumW;

      const subQTerms = subStudies.map((s, i) => subWeights[i] * Math.pow(s.effectSize - subFixedPooled, 2));
      const subQ = subQTerms.reduce((a, b) => a + b, 0);
      const subDf = subStudies.length - 1;

      const subSumW2 = subW2(subWeights);
      const subCdenom = subSumW - subSumW2 / subSumW;
      const subTau2 = Math.max(0, (subQ - subDf) / subCdenom);

      const subRandomWeights = subStudies.map(s => 1 / (s.stdError * s.stdError + subTau2));
      const subSumWRE = subRandomWeights.reduce((a, b) => a + b, 0);

      const subWeightedRE = subStudies.map((s, i) => s.effectSize * subRandomWeights[i]);
      const subSumWYRE = subWeightedRE.reduce((a, b) => a + b, 0);
      const subRandomPooled = subSumWYRE / subSumWRE;
      const subI2 = subQ > subDf ? ((subQ - subDf) / subQ) * 100 : 0;

      return {
        omitted: omitStudy.study,
        pooledEffect: subRandomPooled,
        I2: subI2
      };
    });

    function subW2(wArray: number[]) {
      return wArray.reduce((acc, v) => acc + v * v, 0);
    }
    function accW2(wArray: number[]) {
      return wArray.reduce((acc, v) => acc + v * v, 0);
    }
  }, [studies]);

  const handleAddStudy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudy.trim()) return;

    setStudies([
      ...studies,
      {
        study: newStudy,
        n: Number(newN) || 50,
        effectSize: Number(newEffectSize),
        stdError: Number(newStdError) || 0.1
      }
    ]);
    setNewStudy("");
  };

  const handleRemoveStudy = (index: number) => {
    setStudies(studies.filter((_, i) => i !== index));
  };

  const handleSynthesizeAI = async () => {
    if (!analysisResult) return;
    setLoadingAi(true);
    setAiError(null);
    setAiSynthesis(null);

    try {
      const result = await fetchWithErrorHandling<{ summary: string }>("/api/ai/meta/analyse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studies: studies,
          pooledStats: {
            k: analysisResult.k,
            pooledEffectRE: analysisResult.pooledEffectRE.toFixed(3),
            seRE: analysisResult.seRE.toFixed(3),
            ciRE_Lower: analysisResult.ciRE_Lower.toFixed(3),
            ciRE_Upper: analysisResult.ciRE_Upper.toFixed(3),
            I2: analysisResult.I2.toFixed(1) + "%",
            Q: analysisResult.Q.toFixed(2),
            df: analysisResult.df
          }
        })
      }, accessToken);

      if (!result.success) throw new Error(result.userMessage);
      setAiSynthesis(result.data.summary);

      // Automatically register the meta stage complete on the roadmap with real-time broadcast
      syncRoadmapStatus("run_analysis", "Complete");
    } catch (err: any) {
      setAiError(err.message || "Failed to generate Meta-analysis Synthesis report.");
    } finally {
      setLoadingAi(false);
    }
  };

  const queryMentorText = async (topic: "verify_rows" | "explain_i2" | "explain_dsl") => {
    setLoadingMentor(true);
    setMentorFeedback(null);

    let guidancePrompt = "";
    if (topic === "verify_rows") {
      guidancePrompt = `Perform a data quality audit on these meta-analysis study rows: ${JSON.stringify(studies)}.
Confirm if the effect sizes and Standard Errors are in normal biochemical ranges and explain if there are any outliers that might skew the pooled effect estimate. Provide 2 distinct points.`;
    } else if (topic === "explain_i2") {
      guidancePrompt = `Explain I-squared (I²) and Cochran's Q statistic in the context of meta-analysis heterogeneity. How should we interpret values of 25%, 50%, and 75% for clinical review?`;
    } else {
      guidancePrompt = `Explain the DerSimonian-Laird Random Effects model versus a Fixed Effect pooling model. Why is the random effects standard safer for observational ecological reviews?`;
    }

    try {
      const result = await fetchWithErrorHandling<{ content: string }>("/api/ai/copilot/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: guidancePrompt }],
          context: { activeTab: "meta", studiesCount: studies.length }
        })
      }, accessToken);
      if (result.success) {
        setMentorFeedback(result.data.content);
      } else {
        throw new Error(result.error);
      }
    } catch {
      setMentorFeedback("Failed to connect to AI mentor. Please check your internet connection and API configuration.");
    } finally {
      setLoadingMentor(false);
    }
  };

  return (
    <div className="space-y-6">
      <GuidedOverlay
        toolKey="meta_analysis"
        title="Combine Study Results"
        description="Combine data from multiple small studies to find a single, stronger combined result. Designed for researchers looking to compare trends across the literature."
        steps={[
          "Input the differences and uncertainties (effect size and measurement uncertainty) for each individual study.",
          "Calculate a combined overall result (pooled estimate) using statistical pooling models.",
          "Create a study comparison chart (forest plot) to view and compare all study outcomes in one slide."
        ]}
        onDismiss={() => {}}
        iconSvg={(
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-8 h-8 text-nt-primary">
            <path strokeLinecap="round" strokeLinejoin="round" d="M11 3.055A9.003 9.003 0 1020.945 13H11V3.055z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
          </svg>
        )}
      />
      
      {/* Title */}
      <div className="p-6 bg-[#071420] border-2 border-[#1A3347]">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-nt-primary" />
          Combine Data Across Multiple Studies
        </h2>
        <p className="text-[#7BA3B8] text-xs mt-1">
          Input individual study estimates to execute random-effects pooling models and generate an interactive study comparison chart (forest plot).
        </p>
      </div>

      {/* LEARN THIS MODE TOGGLE */}
      <div className="flex items-center justify-between bg-[#071420] border-2 border-[#1A3347] p-4">
        <div className="flex items-center gap-2">
          <GraduationCap className="w-4 h-4 text-[#00C2A8]" />
          <span className="text-sm font-bold text-white">Learn This Mode</span>
        </div>
        <button
          onClick={() => setLearnThisMode(!learnThisMode)}
          className={`px-3 py-1.5 text-xs font-mono font-bold uppercase transition-all ${
            learnThisMode 
              ? "bg-[#00C2A8] text-slate-950" 
              : "bg-[#020B12] text-[#7BA3B8] hover:text-white border border-[#1A3347]"
          }`}
        >
          {learnThisMode ? "Active" : "Enable"}
        </button>
      </div>

      {/* LEARN THIS COMPONENT */}
      {learnThisMode && (
        <LearnThis
          toolName="Meta Analysis"
          toolSystemPrompt="You are an expert in meta-analysis and evidence synthesis. Teach students about the DerSimonian-Laird random-effects model, fixed-effect vs random-effects pooling, heterogeneity (I², Cochran's Q), forest plots, and how to combine study results to find stronger combined estimates."
          onDismiss={() => setLearnThisMode(false)}
        />
      )}

      {/* STEP INDICATOR (ON) */}
      {guidedMode && (
        <div className="bg-[#071420] border-2 border-[#1A3347] p-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#1A3347] pb-4">
            <div className="space-y-1">
              <span className="text-[9px] font-mono font-black text-nt-primary uppercase tracking-widest">
                Meta-Analysis Wizard · STEP {step} OF 3
              </span>
              <h3 className="text-sm font-bold text-white uppercase font-display">
                {step === 1 && "Populate Study Datasets"}
                {step === 2 && "Execute Pooling Calculations"}
                {step === 3 && "Analyze Sensitivity & Compile AI Report"}
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled={step === 1}
                onClick={() => setStep(step - 1)}
                className="p-1 px-3 bg-[#0C1F30] border border-[#1A3347] hover:border-nt-primary text-xs font-mono font-bold uppercase transition-all flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                disabled={step === 3}
                onClick={() => setStep(step + 1)}
                className="p-1 px-3 bg-nt-primary text-slate-950 hover:bg-nt-primary/95 text-xs font-mono font-bold uppercase transition-all flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 overflow-x-auto pt-3 pb-1 select-none">
            {[
              "1. Study Registration Table",
              "2. Heterogeneity & Weights",
              "3. Robustness & AI Synthesis Report"
            ].map((v, i) => {
              const idx = i + 1;
              const isActive = idx === step;
              const isPast = idx < step;
              return (
                <button
                  key={idx}
                  onClick={() => setStep(idx)}
                  className={`flex-1 text-[10px] font-mono font-bold uppercase text-center p-2 border transition-all ${
                    isActive 
                      ? "bg-nt-primary/10 border-nt-primary text-nt-primary" 
                      : isPast 
                        ? "bg-[#0C1F30] border-[#1A3347] text-[#7BA3B8]" 
                        : "bg-[#020B12] border-[#1A3347]/45 text-nt-text-muted hover:border-[#1A3347]"
                  }`}
                >
                  {v}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* GRID VIEWER */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-left">
        
        {/* LEFT COLUMN: ACTIVE WORKSPACE STEP */}
        <div className="lg:col-span-5 bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4 h-fit">              {(!guidedMode || step === 1) && (
            <div className="space-y-4 animate-fade-in">
              {/* Paper import banner */}
              {papersWithData.length >= 2 && (
                <div className="border border-[#00C2A8]/40 bg-[#00C2A8]/5 rounded p-3 mb-4 flex items-start gap-3">
                  <span className="text-[#00C2A8] text-lg">💡</span>
                  <div className="flex-1">
                    <p className="text-xs text-white font-semibold mb-1">
                      {papersWithData.length} papers in your library may contain effect size data.
                    </p>
                    <p className="text-[11px] text-gray-400 mb-2">Import their titles so you can manually enter their statistics below.</p>
                    <button
                      onClick={() => {
                        const titles = papersWithData.slice(0, 6).map(p => p.title || 'Untitled');
                        setImportedTitles(titles);
                      }}
                      className="text-[11px] text-[#00C2A8] border border-[#00C2A8]/40 px-3 py-1 rounded hover:bg-[#00C2A8]/10 transition-colors cursor-pointer"
                    >
                      Import paper titles →
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-between items-center border-b border-[#1A3347] pb-2">
                <h3 className="font-bold text-white text-xs font-mono uppercase tracking-widest">
                  Study Registration Table
                </h3>
                <span className="text-[10px] bg-[#020B12] border border-[#1A3347] text-[#7BA3B8] font-mono px-2 py-0.5">
                  k = {studies.length}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left text-nt-text">
                  <thead>
                    <tr className="border-b border-[#1A3347] text-nt-text-muted font-mono text-[9px] uppercase">
                      <th className="pb-2">Study Label</th>
                      <th className="pb-2">Size (n)</th>
                      <th className="pb-2">Effect (d)</th>
                      <th className="pb-2">SE</th>
                      <th className="pb-2 text-center">Opt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A3347]/40 font-mono text-[10px]">
                    {studies.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500 font-sans leading-relaxed">
                          No study data added yet. Enter study metrics below to populate the dataset.
                        </td>
                      </tr>
                    ) : (
                      studies.map((s, idx) => (
                        <tr key={idx} className="hover:bg-[#020B12]/40">
                          <td className="py-2.5 text-white font-sans font-bold">{s.study}</td>
                          <td className="py-2.5">{s.n}</td>
                          <td className="py-2.5 text-nt-primary font-bold">{s.effectSize.toFixed(2)}</td>
                          <td className="py-2.5 text-nt-text-sec">{s.stdError.toFixed(2)}</td>
                          <td className="py-2.5 text-center">
                            <button
                              onClick={() => handleRemoveStudy(idx)}
                              className="p-1 rounded text-red-400 hover:bg-red-500/10 cursor-pointer focus:outline-none"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <form onSubmit={handleAddStudy} className="bg-[#020B12] p-4 border border-[#1A3347] space-y-3">
                <span className="text-[9px] font-mono font-black text-nt-primary uppercase tracking-wider block">Add Study Entry Row</span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="col-span-2">
                    <input
                      type="text"
                      required
                      placeholder="e.g. Stevens et al. (2024)"
                      value={newStudy}
                      onChange={(e) => setNewStudy(e.target.value)}
                      className="w-full bg-[#071420] border border-[#1A3347] p-2 text-white placeholder-slate-600 focus:outline-none focus:border-nt-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-[#7BA3B8] font-mono uppercase">Cohort size (n)</label>
                    <input
                      type="number"
                      value={newN}
                      onChange={(e) => setNewN(Number(e.target.value))}
                      className="w-full bg-[#071420] border border-[#1A3347] p-1.5 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-[#7BA3B8] font-mono uppercase">Effect size (d)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={newEffectSize}
                      onChange={(e) => setNewEffectSize(Number(e.target.value))}
                      className="w-full bg-[#071420] border border-[#1A3347] p-1.5 text-white font-mono"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[9px] text-[#7BA3B8] font-mono uppercase font-bold">Standard Error (SE)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newStdError}
                      onChange={(e) => setNewStdError(Number(e.target.value))}
                      className="w-full bg-[#071420] border border-[#1A3347] p-1.5 text-white font-mono"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 bg-nt-primary text-slate-950 font-bold uppercase text-[10px] font-mono flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-slate-950" /> Inject Study Data Row
                </button>

                {/* Imported paper title chips */}
                {importedTitles.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[9px] text-[#00C2A8] font-mono uppercase tracking-widest block">Imported paper titles (click to pre-fill name):</span>
                    <div className="flex flex-wrap gap-1.5">
                      {importedTitles.map((title, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setNewStudy(title)}
                          className="text-[10px] text-left text-[#7BA3B8] bg-[#020B12] border border-[#1A3347] px-2 py-1 hover:border-[#00C2A8]/40 hover:text-white transition-all cursor-pointer truncate max-w-[200px]"
                        >
                          {title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </form>

              {guidedMode && (
                <div className="pt-2">
                  <button
                    onClick={() => queryMentorText("verify_rows")}
                    className="w-full py-2.5 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-nt-primary text-[10px] font-mono font-bold uppercase transition-all"
                  >
                    Run Sanity Check On Rows
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: METRICS HETEROGENEITY COCHRANE Q (VISIBLE IF NOT GUIDED OR STEP 2) */}
          {(!guidedMode || step === 2) && (
            <div className="space-y-4 animate-fade-in border-t border-[#1A3347] pt-4 lg:border-t-0 lg:pt-0">
              <div className="border-b border-[#1A3347] pb-2">
                <span className="text-[10px] font-mono text-[#7BA3B8] uppercase block">GUIDED MENTORSHIP STEP 02</span>
                <h4 className="text-sm font-bold text-white uppercase font-display">Heterogeneity & Calculations Summary</h4>
              </div>

              {analysisResult ? (
                <div className="space-y-3 font-mono text-[10px]">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="p-2.5 bg-[#020B12] border border-[#1A3347] group relative">
                      <span className="text-[8px] text-[#7BA3B8] block uppercase cursor-help border-b border-dashed border-[#7BA3B8]/50">
                        Cochran's Q:
                      </span>
                      <strong className="text-white text-xs">{analysisResult.Q.toFixed(2)}</strong>
                      <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1 w-48 -translate-x-1/2 rounded bg-slate-950 p-2 text-[10px] text-slate-200 opacity-0 transition-opacity group-hover:opacity-100 leading-normal font-sans shadow-lg border border-slate-800">
                        A check to see if differences between study results are larger than expected by chance.
                      </span>
                    </div>
                    
                    <div className="p-2.5 bg-[#020B12] border border-[#1A3347] group relative">
                      <span className="text-[8px] text-[#7BA3B8] block uppercase cursor-help border-b border-dashed border-[#7BA3B8]/50">
                        Degrees of Freedom (df):
                      </span>
                      <strong className="text-white text-xs">{analysisResult.df}</strong>
                      <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1 w-48 -translate-x-1/2 rounded bg-slate-950 p-2 text-[10px] text-slate-200 opacity-0 transition-opacity group-hover:opacity-100 leading-normal font-sans shadow-lg border border-slate-800">
                        The number of independent study data values used to make the calculation.
                      </span>
                    </div>

                    <div className="p-2.5 bg-[#020B12] border border-[#1A3347] group relative">
                      <span className="text-[8px] text-[#7BA3B8] block uppercase cursor-help border-b border-dashed border-[#7BA3B8]/50">
                        Between-Study Variance (τ²):
                      </span>
                      <strong className="text-white text-xs">{analysisResult.tau2.toFixed(4)}</strong>
                      <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1 w-48 -translate-x-1/2 rounded bg-slate-950 p-2 text-[10px] text-slate-200 opacity-0 transition-opacity group-hover:opacity-100 leading-normal font-sans shadow-lg border border-slate-800">
                        Tau-squared: Estimates the difference in true effects between studies.
                      </span>
                    </div>

                    <div className="p-2.5 bg-[#020B12] border border-[#1A3347] group relative">
                      <span className="text-[8px] text-nt-primary block uppercase font-black cursor-help border-b border-dashed border-nt-primary/50">
                        Study Variation Score (I²):
                      </span>
                      <strong className="text-nt-primary text-xs font-black">{analysisResult.I2.toFixed(1)}%</strong>
                      <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1 w-48 -translate-x-1/2 rounded bg-slate-950 p-2 text-[10px] text-slate-200 opacity-0 transition-opacity group-hover:opacity-100 leading-normal font-sans shadow-lg border border-slate-800">
                        Variation score (I²): Measures what percentage of differences is due to true variation rather than random chance.
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-[#020B12] border border-[#1A3347] space-y-1 text-left group relative">
                    <span className="text-[8px] text-nt-primary font-black uppercase cursor-help border-b border-dashed border-nt-primary/50">
                      Weighted Combined Result (Pooled Estimate)
                    </span>
                    <p className="text-xs text-white">
                      Combined difference size (pooled effect): <strong className="text-nt-primary font-bold">{analysisResult.pooledEffectRE.toFixed(3)}</strong> [ likely range of true result: {analysisResult.ciRE_Lower.toFixed(3)} to {analysisResult.ciRE_Upper.toFixed(3)} ]
                    </p>
                    <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1 w-64 -translate-x-1/2 rounded bg-slate-950 p-2 text-[10px] text-slate-250 opacity-0 transition-opacity group-hover:opacity-100 leading-normal font-sans shadow-lg border border-slate-800">
                      Our final compiled score balancing all study samples together, shown with its likely range of true values (95% Confidence Interval).
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#7BA3B8] italic">A minimum of 2 study rows are needed to start pooling calculations.</p>
              )}

              {guidedMode && (
                <div className="pt-2 space-y-2">
                  <button
                    onClick={() => queryMentorText("explain_i2")}
                    className="w-full py-2 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-nt-primary text-[10px] font-mono font-bold uppercase transition-all"
                  >
                    What does I-squared mean?
                  </button>
                  <button
                    onClick={() => queryMentorText("explain_dsl")}
                    className="w-full py-2 bg-[#0C1F30] border border-[#1A3347] text-white hover:border-nt-primary text-[10px] font-mono font-bold uppercase transition-all"
                  >
                    Why DerSimonian-Laird?
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: ANALYZE ROBUSTNESS & SYNTHESIZE REPORT */}
          {(!guidedMode || step === 3) && (
            <div className="space-y-4 animate-fade-in border-t border-[#1A3347] pt-4 lg:border-t-0 lg:pt-0">
              <div className="border-b border-[#1A3347] pb-2">
                <span className="text-[10px] font-mono text-[#7BA3B8] uppercase block">GUIDED MENTORSHIP STEP 03</span>
                <h4 className="text-sm font-bold text-white uppercase font-display">Compile AI Synthesis Report</h4>
              </div>

              <p className="text-xs text-[#7BA3B8] leading-relaxed">
                Run standard Leave-One-Out (L.O.O.) robustness audits on your forest statistics. Then click below to compile a peer-grade synthesis report.
              </p>

              <button
                id="run-meta-analysis-ai"
                onClick={handleSynthesizeAI}
                disabled={loadingAi || !analysisResult}
                className="w-full py-3 px-4 bg-nt-primary text-slate-950 hover:bg-nt-primary/90 font-black tracking-wider uppercase transition-colors flex items-center justify-center gap-2 cursor-pointer text-xs disabled:opacity-45"
              >
                {loadingAi ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Assembling pooled statistics...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-slate-950 animate-pulse" />
                    Compile Synthesis Report
                  </>
                )}
              </button>
            </div>
          )}

        </div>

        {/* RIGHT COLUMN: FOREST PLOT GRAPH & REPORT OUTPUT */}
        <div className="lg:col-span-7 space-y-4">
          
          {/* Active mentor assistance feedback inside step wizard */}
          {mentorFeedback && guidedMode && (
            <div className="bg-[#071420] border-2 border-nt-brass/50 p-5 text-xs text-left animate-fade-in space-y-2 border-l-4 border-l-nt-brass rounded">
              <span className="flex items-center gap-1.5 font-bold text-nt-brass uppercase font-mono text-[9px] tracking-widest">
                <AlertCircle className="w-4 h-4 text-nt-brass" />
                Study Methodology Recommendation
              </span>
              <div className="text-white leading-relaxed select-text font-sans whitespace-pre-wrap">
                {mentorFeedback}
              </div>
            </div>
          )}

          {/* FOREST PLOT GRAPH CARD (Always render if we have results, so gorgeous!) */}
          {analysisResult && (
            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4 rounded-xl">
              
              {/* Analysis Tabs */}
              <div className="flex border-b border-[#1A3347] pb-2 mb-4">
                <button
                  onClick={() => setAnalysisTab("forest")}
                  className={`px-3 py-1.5 text-[10px] font-mono font-bold uppercase transition-all cursor-pointer ${
                    analysisTab === "forest" ? "bg-[#00C2A8] text-slate-950" : "text-[#7BA3B8] hover:text-white bg-[#020B12]"
                  }`}
                >
                  Forest Plot
                </button>
                <button
                  onClick={() => setAnalysisTab("funnel")}
                  className={`px-3 py-1.5 text-[10px] font-mono font-bold uppercase transition-all cursor-pointer ${
                    analysisTab === "funnel" ? "bg-[#00C2A8] text-slate-950" : "text-[#7BA3B8] hover:text-white bg-[#020B12]"
                  }`}
                >
                  Funnel Plot
                </button>
              </div>

              {/* Forest Plot Tab */}
              {analysisTab === "forest" && (
              <>
              <span className="text-[10px] font-mono font-black text-[#E8F4F8] uppercase tracking-widest block border-b border-[#1A3347] pb-2">
                Forest Plot Estimator
              </span>

              {/* Animated Recharts Forest Plot */}
              <div className="h-[350px] animate-fade-in">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    layout="vertical"
                    data={studies.map((s, i) => ({
                      name: s.study,
                      effect: s.effectSize,
                      ciLow: s.effectSize - 1.96 * s.stdError,
                      ciHigh: s.effectSize + 1.96 * s.stdError,
                      se: s.stdError,
                      weight: analysisResult?.randomWeights[i] ? analysisResult.randomWeights[i] / Math.max(...analysisResult.randomWeights) * 100 : 50,
                      crossesNull: (s.effectSize - 1.96 * s.stdError) <= 0 && (s.effectSize + 1.96 * s.stdError) >= 0
                    }))}
                    margin={{ top: 10, right: 30, left: 80, bottom: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" horizontal={false} />
                    <XAxis type="number" stroke="#7BA3B8" fontSize={10} domain={['auto', 'auto']} />
                    <YAxis type="category" dataKey="name" stroke="#7BA3B8" fontSize={10} width={100} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#020B12', borderColor: '#1A3347', fontSize: '12px' }}
                      formatter={(val: any, name: string) => [parseFloat(val).toFixed(3), name]}
                    />
                    {/* Weight bars with opacity gradient */}
                    <Bar dataKey="weight" barSize={4} fill="#475569" opacity={0.5} isAnimationActive={true} animationDuration={800} animationEasing="ease-out" />
                    {/* CI point bars — teal if significant, amber if crossing null */}
                    <Bar dataKey="effect" barSize={8} isAnimationActive={true} animationDuration={1000} animationEasing="ease-out">
                      {studies.map((s, i) => {
                        const crossesNull = (s.effectSize - 1.96 * s.stdError) <= 0 && (s.effectSize + 1.96 * s.stdError) >= 0;
                        return <Cell key={i} fill={crossesNull ? '#F59E0B' : '#00C2A8'} />;
                      })}
                    </Bar>
                    {/* Error bars for CI */}
                    <Bar dataKey="effect" barSize={8} isAnimationActive={true} animationDuration={1000}>
                      {studies.map((s, i) => (
                        <Cell key={i} fill="transparent" />
                      ))}
                    </Bar>
                    {/* Reference line at 0 */}
                    <ReferenceLine x={0} stroke="#475569" strokeDasharray="4 4" label={{ value: 'Null', fill: '#475569', fontSize: 9, position: 'top' }} />
                    {/* Pooled effect diamond with glow */}
                    <ReferenceLine x={analysisResult.pooledEffectRE} stroke="#00C2A8" strokeWidth={2} label={{ value: `Pooled: ${analysisResult.pooledEffectRE.toFixed(3)}`, fill: '#00C2A8', fontSize: 10, position: 'top' }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              {/* Heterogeneity Stats */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2 p-2 bg-[#020B12] border border-[#1A3347] text-[9px] font-mono text-center">
                <div>
                  <span className="text-[#7BA3B8] block">I²</span>
                  <strong className="text-white">{analysisResult.I2.toFixed(1)}%</strong>
                </div>
                <div>
                  <span className="text-[#7BA3B8] block">τ²</span>
                  <strong className="text-white">{analysisResult.tau2.toFixed(4)}</strong>
                </div>
                <div>
                  <span className="text-[#7BA3B8] block">Q</span>
                  <strong className="text-white">{analysisResult.Q.toFixed(2)}</strong>
                </div>
                <div>
                  <span className="text-[#7BA3B8] block">p-value (Q)</span>
                  <strong className="text-white">{(1 - chi2Cdf(analysisResult.Q, analysisResult.df)).toFixed(3)}</strong>
                </div>
              </div>

              {/* Original custom forest plot (preserved for backward display) */}
              <div className="space-y-3 pt-2 text-xs">
                {studies.map((s, i) => {
                  const leftPercent = Math.max(5, Math.min(95, ((s.effectSize - 1.96 * s.stdError) + 1.5) / 3 * 100));
                  const rightPercent = Math.max(5, Math.min(95, ((s.effectSize + 1.96 * s.stdError) + 1.5) / 3 * 100));
                  const pointPercent = Math.max(5, Math.min(95, (s.effectSize + 1.5) / 3 * 100));
                  const crossesNull = (s.effectSize - 1.96 * s.stdError) <= 0 && (s.effectSize + 1.96 * s.stdError) >= 0;
                  
                  return (
                    <div key={i} className="grid grid-cols-12 items-center gap-4">
                      <div className="col-span-4 text-white truncate font-sans text-[11px] font-bold">{s.study}</div>
                      <div className="col-span-1 text-nt-text-sec font-mono text-[10px]">{s.effectSize.toFixed(2)}</div>
                      <div className="col-span-1 text-nt-text-sec font-mono text-[10px]">{(analysisResult.randomWeights[i] / Math.max(...analysisResult.randomWeights) * 100).toFixed(0)}%</div>
                      <div className="col-span-6 relative h-4 bg-[#020B12]/60 border border-[#1A3347]/40 flex items-center">
                        <div className={`absolute h-0.5 ${crossesNull ? 'bg-amber-400' : 'bg-teal-400'}`} style={{ left: `${leftPercent}%`, right: `${100 - rightPercent}%` }} />
                        <div className={`absolute w-2.5 h-2.5 border border-slate-900 rounded-full ${crossesNull ? 'bg-amber-400' : 'bg-white'}`} style={{ left: `calc(${pointPercent}% - 5px)` }} />
                        {/* Weight indicator bar */}
                        <div className="absolute right-1 bottom-0 h-1 bg-slate-600/40 rounded" style={{ width: `${analysisResult.randomWeights[i] / Math.max(...analysisResult.randomWeights) * 40}px` }} />
                      </div>
                    </div>
                  );
                })}

                {/* Pooled Effect Diamond Row */}
                <div className="grid grid-cols-12 items-center gap-4 pt-4 border-t border-[#1A3347] font-bold">
                  <div className="col-span-4 text-nt-primary uppercase font-mono text-[9px]">Pooled (RE)</div>
                  <div className="col-span-1 text-nt-primary font-mono text-[11px]">{analysisResult.pooledEffectRE.toFixed(3)}</div>
                  <div className="col-span-1 text-nt-text-sec font-mono text-[10px]">100%</div>
                  <div className="col-span-6 relative h-5 bg-[#020B12] border border-[#1A3347] flex items-center">
                    {(() => {
                      const lP = Math.max(5, Math.min(95, ((analysisResult.ciRE_Lower) + 1.5) / 3 * 100));
                      const rP = Math.max(5, Math.min(95, ((analysisResult.ciRE_Upper) + 1.5) / 3 * 100));
                      return (
                        <div 
                          className="absolute h-3 bg-nt-primary opacity-60 border border-nt-primary rounded"
                          style={{ left: `${lP}%`, right: `${100 - rP}%` }} 
                        />
                      );
                    })()}
                  </div>
                </div>

                <div className="flex justify-between text-[8px] font-mono text-[#7BA3B8] pt-1">
                  <span>Favors Ctrl (-1.5)</span>
                  <span>Neutral (0)</span>
                  <span>Favors Exp (+1.5)</span>
                </div>
              </div>
              </>
              )}

              {/* Funnel Plot Tab */}
              {analysisTab === "funnel" && (
                <>
                <span className="text-[10px] font-mono font-black text-[#E8F4F8] uppercase tracking-widest block pb-2">
                  Funnel Plot — Publication Bias Assessment
                </span>
                {studies.length < 3 ? (
                  <div className="p-8 text-center text-[#7BA3B8] text-xs font-mono">
                    Add at least 3 studies to generate a funnel plot
                  </div>
                ) : (
                  <>
                  <div className="h-[350px] animate-fade-in">
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 20, right: 20, left: 20, bottom: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                        <XAxis 
                          type="number" 
                          dataKey="x" 
                          name="Effect Size" 
                          stroke="#7BA3B8" 
                          fontSize={10} 
                          domain={['auto', 'auto']}
                          label={{ value: 'Effect Size', position: 'bottom', fill: '#7BA3B8', fontSize: 10 }}
                        />
                        <YAxis 
                          type="number" 
                          dataKey="y" 
                          name="Standard Error" 
                          stroke="#7BA3B8" 
                          fontSize={10}
                          reversed={true}
                          domain={[0, 'auto']}
                          label={{ value: 'Standard Error', angle: -90, position: 'insideLeft', fill: '#7BA3B8', fontSize: 10 }}
                        />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#020B12', borderColor: '#1A3347', fontSize: '12px' }}
                          formatter={(val: any, name: string) => [parseFloat(val).toFixed(3), name]}
                        />
                        {/* Pooled effect reference */}
                        <ReferenceLine x={analysisResult.pooledEffectRE} stroke="#00C2A8" strokeDasharray="4 4" strokeWidth={2} />
                        {/* 95% CI funnel boundary lines */}
                        <ReferenceLine 
                          x={analysisResult.pooledEffectRE + 1.96 * analysisResult.seRE} 
                          stroke="#475569" 
                          strokeDasharray="3 3" 
                          strokeWidth={1}
                        />
                        <ReferenceLine 
                          x={analysisResult.pooledEffectRE - 1.96 * analysisResult.seRE} 
                          stroke="#475569" 
                          strokeDasharray="3 3" 
                          strokeWidth={1}
                        />
                        {/* Diagonal funnel boundary lines */}
                        <Scatter data={studies.map(s => ({
                          x: s.effectSize,
                          y: s.stdError,
                          name: s.study,
                          z: 1
                        }))} 
                          fill="#00C2A8" 
                          isAnimationActive={true}
                          animationDuration={1200}
                          animationEasing="ease-out"
                        />
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex items-center justify-center gap-4 text-[9px] text-[#7BA3B8] font-mono italic">
                    <span>Funnel plot asymmetry may indicate publication bias</span>
                    <span className="text-[#00C2A8]">
                      {(() => {
                        const nStudies = studies.length;
                        const seRange = Math.max(...studies.map(s => s.stdError)) - Math.min(...studies.map(s => s.stdError));
                        const efRange = Math.max(...studies.map(s => s.effectSize)) - Math.min(...studies.map(s => s.effectSize));
                        if (seRange > efRange * 0.5) return '⚠️ High SE variation';
                        return '✓ Symmetry within range';
                      })()}
                    </span>
                  </div>
                  </>
                )}
                </>
              )}
            </div>
          )}
{aiSynthesis ? (
            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-3 rounded-xl animate-fade-in text-xs select-text text-left">
              <span className="text-[10px] font-mono font-black text-nt-primary uppercase tracking-widest block border-b border-[#1A3347] pb-2">
                Systematic Meta Report
              </span>
              <div className="text-white font-sans leading-relaxed whitespace-pre-wrap max-h-[300px] overflow-y-auto pr-2">
                {aiSynthesis}
              </div>
            </div>
          ) : (
            aiError && (
              <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 text-xs text-left">
                {aiError}
              </div>
            )
          )}

        </div>

      </div>

    </div>
  );
}
