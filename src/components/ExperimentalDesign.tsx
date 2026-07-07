import React, { useState } from "react";
import MarkdownRenderer from "./MarkdownRenderer";
import { 
  ListPlus, 
  HelpCircle, 
  FileText, 
  Download, 
  Copy, 
  RefreshCw, 
  AlertCircle, 
  Sparkles, 
  CheckCircle, 
  Lock 
} from "lucide-react";
import { Profile } from "../types";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import CitationStrip from "./CitationStrip";
import { useAuth } from "../contexts/AuthContext";

interface ExperimentalDesignProps {
  profile?: Profile;
  onPaywallTrigger?: () => void;
}

export default function ExperimentalDesign({ profile, onPaywallTrigger }: ExperimentalDesignProps) {
  const { accessToken } = useAuth();
  const [loading, setLoading] = useState(false);
  const [designMarkdown, setDesignMarkdown] = useState("");
  const [errorStatus, setErrorStatus] = useState<string | null>(null);
  const [copiedStatus, setCopiedStatus] = useState(false);

  // Selector mode
  const [mode, setMode] = useState<"questionnaire" | "freeform">("freeform");

  // Custom freeform prompt
  const [freeformPrompt, setFreeformPrompt] = useState("");

  // Questionnaire inputs State
  const [idea, setIdea] = useState("");
  const [hypothesis, setHypothesis] = useState("");
  const [variables, setVariables] = useState("");
  const [measurements, setMeasurements] = useState("");

  const handleGenerateDesign = async () => {
    // Pricing gate for freeform / automated advanced experimental generation (Part of Pricing Barriers)
    const isPrivate = profile?.tier === "private";
    if (isPrivate && mode === "freeform") {
      if (onPaywallTrigger) {
        onPaywallTrigger();
        return;
      }
    }

    const primaryInput = mode === "freeform" ? freeformPrompt : idea;
    if (!primaryInput.trim()) {
      setErrorStatus("Please enter your research idea or question to generate your plan.");
      return;
    }

    setLoading(true);
    setErrorStatus(null);
    setDesignMarkdown("");

    try {
      const result = await fetchWithErrorHandling<{ designMarkdown: string }>("/api/ai/experimental-design", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "freeform" 
            ? { 
                idea: `UNRESTRICTED CUSTOM DESIGN REQUEST: ${freeformPrompt}`,
                hypothesis: "Generate standard null and alternative hypothesis lines.",
                variables: "Formulate dependent, independent, positive, and negative control parameters.",
                measurements: "Predict standard laboratory spectrographic or volumetric measurement systems."
              }
            : { idea, hypothesis, variables, measurements }
        ),
      }, accessToken);

      if (!result.success) {
        throw new Error(result.userMessage);
      }
      setDesignMarkdown(result.data.designMarkdown || "");
    } catch (err: any) {
      console.error(err);
      setErrorStatus(err?.message || "AI generation failed. Please try again in a moment.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!designMarkdown) return;
    navigator.clipboard.writeText(designMarkdown);
    setCopiedStatus(true);
    setTimeout(() => setCopiedStatus(false), 2000);
  };

  const handleDownload = () => {
    if (!designMarkdown) return;
    const blob = new Blob([designMarkdown], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "scientific_experimental_design.md";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="space-y-6 animate-fade-in text-left">
      
      {/* Title */}
      <div className="p-6 bg-[#1f1634] border-2 border-[#322154] relative rounded-xl">
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <ListPlus className="w-5 h-5 text-[#8b5cf6]" />
          Advanced Scientific Experimental Designer
        </h2>
        <p className="text-slate-400 text-sm mt-1 leading-relaxed">
          Formulate complete physical experiments following the scientific method framework. Input details to auto-generate variables matrices, safety checklists, and outcome statistics.
        </p>

        {/* MODE SELECTOR */}
        <div id="experimental-mode-switches" className="absolute top-6 right-6 flex bg-[#0a080f] border border-[#322154] overflow-hidden">
          <button
            onClick={() => setMode("freeform")}
            className={`px-3 py-1.5 text-[12px] font-mono font-bold transition-all cursor-pointer ${
              mode === "freeform" ? "bg-[#8b5cf6] text-slate-950" : "text-[#8b5cf6] hover:text-white"
            }`}
          >
            {profile?.tier === "private" && (
              <Lock className="w-2.5 h-2.5 inline mr-1 text-[#a3e635]" />
            )}
            Unconstrained Prompt
          </button>
          <button
            onClick={() => setMode("questionnaire")}
            className={`px-3 py-1.5 text-[12px] font-mono font-bold transition-all cursor-pointer ${
              mode === "questionnaire" ? "bg-[#8b5cf6] text-slate-950" : "text-[#8b5cf6] hover:text-white"
            }`}
          >
            Structured Questionnaire
          </button>
        </div>
      </div>

      {/* Preset Row Removed */}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Questionnaire Form / Freeform Box */}
        <div className="lg:col-span-5 space-y-4 bg-[#1f1634] border-2 border-[#322154] p-5 h-fit text-left">
          
          <div className="pb-3 border-b border-[#322154] flex items-center justify-between">
            <h3 className="font-semibold text-slate-200 text-sm font-mono tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#8b5cf6]" />
              {mode === "freeform" ? "Versatile Core Prompt" : "Structured Standard Fields"}
            </h3>
            
            <span className="text-[11px] font-mono text-[#8b5cf6] bg-[#8b5cf6]/10 px-2 py-0.5 border border-[#8b5cf6]/30">
              {mode === "freeform" ? "UNCONSTRAINED" : "GUIDED FIELDS"}
            </span>
          </div>

          {/* Render inputs matching the selected mode */}
          {mode === "freeform" ? (
            
            profile?.tier === "private" ? (
              /* pricing barrier on freeform custom designs */
              <div className="space-y-4 p-2 py-6 text-center animate-fade-in">
                <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-[#a3e635]/40 flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5 text-[#a3e635]" />
                </div>
                <h4 className="text-sm font-bold text-white font-mono">Unconstrained Design Module</h4>
                <p className="text-[14px] text-[#8b5cf6] leading-relaxed max-w-xs mx-auto">
                  Unrestricted free-prompt scientific method planning is a premium Personal tier tool.
                </p>
                <button
                  onClick={onPaywallTrigger}
                  className="w-full py-2 bg-[#a3e635] hover:bg-amber-500 text-slate-950 font-mono font-bold text-sm transition-colors cursor-pointer"
                >
                  Unlock Personal Tier ($10/mo)
                </button>
              </div>
            ) : (
              <div className="space-y-3.5 text-sm text-left animate-fade-in">
                <p className="text-[#8b5cf6] leading-relaxed">
                  Write any prompt, hypothesis, or test approach into the input below. Our AI designer computes control metrics and produces fully publication-aligned blueprints.
                </p>

                <div className="space-y-1.5 text-left">
                  <label className="text-[13px] font-mono font-bold text-slate-400 block">Custom Research Intent & Parameters</label>
                  <textarea
                    value={freeformPrompt}
                    onChange={(e) => setFreeformPrompt(e.target.value)}
                    placeholder="Enter custom biochemical experimental objectives..."
                    rows={8}
                    className="w-full bg-[#0a080f] border border-[#322154] focus:border-[#8b5cf6] p-3 text-slate-200 placeholder-slate-600 focus:outline-none font-mono text-[14px] leading-relaxed"
                  />
                </div>

                <button
                  onClick={handleGenerateDesign}
                  disabled={loading || !freeformPrompt.trim()}
                  className="w-full py-3 bg-[#8b5cf6] hover:bg-[#8b5cf6] disabled:opacity-40 text-slate-950 font-mono font-bold text-sm tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Generating Microfluidic Matrices...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-slate-950 fill-slate-950" />
                      Compile Custom Design
                    </>
                  )}
                </button>
              </div>
            )

          ) : (
            
            <div className="space-y-3.5 text-sm text-left animate-fade-in">
              <div>
                <label className="block text-[13px] font-mono font-bold text-slate-400 mb-1">
                  1. Your Research Idea or Question
                </label>
                <textarea
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                  placeholder="e.g. Find out if temperature changes how sugar-water glows."
                  rows={3}
                  className="w-full bg-[#0a080f] border border-[#322154] p-2.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-[#8b5cf6] text-sm text-left font-sans"
                />
              </div>

              <div>
                <label className="block text-[13px] font-mono font-bold text-slate-400 mb-1">
                  2. Your Hypothesis / Prediction (Optional)
                </label>
                <textarea
                  value={hypothesis}
                  onChange={(e) => setHypothesis(e.target.value)}
                  placeholder="e.g. If we bake the sugar-water at a higher temperature, then it will glow brighter."
                  rows={2}
                  className="w-full bg-[#0a080f] border border-[#322154] p-2.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-[#8b5cf6] text-sm text-left"
                />
              </div>

              <div>
                <label className="block text-[13px] font-mono font-bold text-slate-400 mb-1">
                  3. Your Variables (What you change & keep the same)
                </label>
                <textarea
                  value={variables}
                  onChange={(e) => setVariables(e.target.value)}
                  placeholder="e.g. What you change: temperature. What you measure: brightness. What stays the same: sugar amount."
                  rows={2}
                  className="w-full bg-[#0a080f] border border-[#322154] p-2.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-[#8b5cf6] text-sm text-left"
                />
              </div>

              <div>
                <label className="block text-[13px] font-mono font-bold text-slate-400 mb-1">
                  4. How You Will Measure Your Results
                </label>
                <input
                  type="text"
                  value={measurements}
                  onChange={(e) => setMeasurements(e.target.value)}
                  placeholder="e.g. Using a simple light sensor or smartphone camera."
                  className="w-full bg-[#0a080f] border border-[#322154] p-2.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-[#8b5cf6] text-sm text-left"
                />
              </div>

              <button
                onClick={handleGenerateDesign}
                disabled={loading}
                className="w-full py-2.5 bg-[#8b5cf6] hover:bg-[#8b5cf6] disabled:opacity-40 text-slate-950 font-mono font-bold transition-colors text-sm flex items-center justify-center gap-2 cursor-pointer shadow"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Compiling Variables Matrix...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Compile Scientific Design
                  </>
                )}
              </button>
            </div>
          )}

          {errorStatus && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-sm text-rose-300 mt-3 text-left">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 inline mr-2 align-middle" />
              <span className="align-middle">{errorStatus}</span>
            </div>
          )}
        </div>

        {/* Output Area */}
        <div className="lg:col-span-7">
          {designMarkdown ? (
            <div className="bg-[#1f1634] border-2 border-[#322154] overflow-hidden flex flex-col h-full min-h-[500px]">
              <div className="bg-[#0a080f] p-4 border-b border-[#322154] flex items-center justify-between">
                <span className="text-[13px] font-mono tracking-wider font-extrabold text-[#8b5cf6] flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                  Compiled Research Design Document
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={handleCopy}
                    className="p-1 px-3 bg-[#322154] hover:bg-[#322154] border border-[#322154] text-white hover:text-[#8b5cf6] transition-colors font-mono text-[12px] tracking-wider cursor-pointer flex items-center gap-1"
                    title="Copy to clipboard"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedStatus ? "Copied" : "Copy"}
                  </button>
                  <button
                    onClick={handleDownload}
                    className="p-1 px-3 bg-[#322154] hover:bg-[#322154] border border-[#322154] text-[#8b5cf6] transition-colors font-mono text-[12px] tracking-wider cursor-pointer flex items-center gap-1"
                    title="Download Design File"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                </div>
              </div>
              <div className="p-6 overflow-y-auto max-h-[550px] overflow-x-hidden bg-[#0a080f]/80">
                <MarkdownRenderer>{designMarkdown}</MarkdownRenderer>
                <CitationStrip citations={undefined} />
              </div>
            </div>
          ) : (
            <div className="bg-[#1f1634]/30 border-2 border-dashed border-[#322154] h-full min-h-[500px] flex flex-col items-center justify-center p-8 text-center">
              <HelpCircle className="w-12 h-12 text-[#8b5cf6] mb-3 opacity-60" />
              <h4 className="text-sm font-mono tracking-wider text-white">Design Canvas Standard State</h4>
              <p className="text-slate-500 text-[13px] max-w-sm mt-1 leading-relaxed">
                Choose the unconstrained custom prompt box to formulate high-performance scientific models, or complete the visual standard fields on the left questionnaire form.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
