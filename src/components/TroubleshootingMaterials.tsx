import React, { useState } from "react";
import MarkdownRenderer from "./MarkdownRenderer";
import { Search, Sparkles, Download, Copy, RefreshCw, AlertCircle, HelpCircle, ShieldAlert, BadgeInfo } from "lucide-react";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import AIResponseRenderer from "./AIResponseRenderer";
import CitationStrip from "./CitationStrip";
import type { StructuredAIResponse } from "./AIResponseRenderer";

export default function TroubleshootingMaterials() {
  const { accessToken } = useAuth();
  const [loading, setLoading] = useState(false);
  const [troubleMarkdown, setTroubleMarkdown] = useState("");
  const [structuredResponse, setStructuredResponse] = useState<StructuredAIResponse | null>(null);
  const [errorStatus, setErrorStatus] = useState<string | null>(null);
  const [troubleCitations, setTroubleCitations] = useState<any[]>([]);
  const [copiedStatus, setCopiedStatus] = useState(false);

  // Input states
  const [technique, setTechnique] = useState("");
  const [symptom, setSymptom] = useState("");
  const [details, setDetails] = useState("");

  const incidentPresets = [
    {
      technique: "PCR Amplification",
      symptom: "No visible band on agarose gel under UV transilluminator",
      details: "Annealing temperature: 62°C. Number of cycles: 30. Polymerase: Taq DNA Polymerase. GC-rich template target gene.",
      badge: "PCR Fail"
    },
    {
      technique: "ELISA Sandwich Assay",
      symptom: "High background noise absorbance in control blank plates",
      details: "BSA block at 1%. Washing repeated 3 times with PBS. Incubation with secondary HRP antibody for 2 hours.",
      badge: "ELISA Optimization"
    },
    {
      technique: "Western Blotting",
      symptom: "Severe smearing and high non-specific background bands",
      details: "12% polyacrylamide gel. Transferred using wet transfer for 90 min at 100V. Primary antibody diluted 1:500 in dry milk.",
      badge: "Western Blot Fail"
    },
    {
      technique: "RNA Extraction",
      symptom: "Low RIN scores and rapid column degradation",
      details: "Extracted from eukaryotic fibrous tissue using standard Trizol method. Final elution in nuclease-free water.",
      badge: "RNA Degradation"
    }
  ];

  const applyPreset = (preset: typeof incidentPresets[0]) => {
    setTechnique(preset.technique);
    setSymptom(preset.symptom);
    setDetails(preset.details);
    setErrorStatus(null);
  };

  const handleRunTrouble = async () => {
    if (!technique.trim() || !symptom.trim()) {
      setErrorStatus("Both laboratory technique and observed failure symptoms are required to run the diagnostician.");
      return;
    }
    setLoading(true);
    setErrorStatus(null);
    setTroubleMarkdown("");
    setStructuredResponse(null);

    try {
      const result = await fetchWithErrorHandling<{ troubleMarkdown: string; structured: StructuredAIResponse; citations?: any[] }>("/api/ai/troubleshooting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ technique, symptom, details }),
      }, accessToken);
      if (!result.success) {
        throw new Error(result.userMessage);
      }
      setTroubleMarkdown(result.data.troubleMarkdown || "");
      setTroubleCitations(result.data.citations || []);
      if (result.data.structured) {
        setStructuredResponse(result.data.structured);
      }
      window.dispatchEvent(new CustomEvent('quanticle-xp', { detail: { action: 'deep_research' } }));
    } catch (err: any) {
      console.error(err);
      setErrorStatus(err.message || "Failed to contact the online AI diagnostician. Please check your network connection or try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!troubleMarkdown) return;
    navigator.clipboard.writeText(troubleMarkdown);
    setCopiedStatus(true);
    setTimeout(() => setCopiedStatus(false), 2000);
  };

  const handleDownload = () => {
    if (!troubleMarkdown) return;
    const blob = new Blob([troubleMarkdown], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Troubleshooting_Lab_Report_${technique.replace(/\s+/g, "_")}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="space-y-6 text-left">
      <div className="p-6 bg-slate-900/50 border border-slate-800 rounded-xl">
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-teal-400" />
          Evidence-Based Lab Troubleshooting & Materials Diagnostician
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          Having assay failures in the physical lab? Enter custom technique and physical symptoms to auto-generate peer-reviewed solutions, root-cause analyses, and reagent control strategies based on classic scientific literature.
        </p>
      </div>

      {/* Preset Row */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col space-y-2 text-left">
        <span className="text-[10px] font-mono text-slate-400 font-bold uppercase tracking-wider">Common Lab Disasters (Select to Auto-Fill):</span>
        <div className="flex flex-wrap gap-2 text-left">
          {incidentPresets.map((p, idx) => (
            <button
              key={idx}
              onClick={() => applyPreset(p)}
              className="px-3 py-1.5 bg-slate-950 hover:bg-slate-80/40 border border-slate-850 hover:border-teal-500/20 text-slate-300 font-medium rounded-lg text-xs cursor-pointer transition-all flex items-center gap-1.5"
            >
              <BadgeInfo className="w-3.5 h-3.5 text-teal-500" />
              <span className="font-bold text-[10px] text-teal-400 font-mono uppercase mr-1">{p.badge}:</span>
              <span className="truncate max-w-[240px]">{p.symptom}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Input Panel */}
        <div className="lg:col-span-5 space-y-4 bg-slate-900 border border-slate-800 rounded-xl p-5 h-fit text-left">
          <div className="pb-3 border-b border-slate-850 flex items-center gap-1.5">
            <Search className="w-4 h-4 text-teal-500" />
            <h3 className="font-semibold text-slate-200 text-sm">Diagnostic Parameters</h3>
          </div>

          <div className="space-y-4 text-xs text-left">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                Laboratory Technique / Protocol Type
              </label>
              <input
                type="text"
                value={technique}
                onChange={(e) => setTechnique(e.target.value)}
                placeholder="e.g. PCR, ELISA, Western Blot, HPLC, CRISPR transfection"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-teal-500 text-xs text-left"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                Observed Symptom / Error Pattern
              </label>
              <textarea
                value={symptom}
                onChange={(e) => setSymptom(e.target.value)}
                placeholder="Describe exactly what failed. (e.g. Faint smears instead of sharp single band, high background absorbance noise, complete cell mortality)."
                rows={3}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-teal-500 text-xs text-left"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                Reaction Parameters & Reagent Details (Optional)
              </label>
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Provide buffer concentrations, pH levels, thermal program coordinates, primer sequence content, or active concentrations."
                rows={3}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-teal-500 text-xs text-left"
              />
            </div>

            <button
              onClick={handleRunTrouble}
              disabled={loading}
              className="w-full py-2.5 bg-teal-500 hover:bg-teal-400 disabled:opacity-40 text-slate-950 font-bold rounded-lg text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shadow"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Diagnosing Protocol Failures...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Run Advanced AI Diagnosis
                </>
              )}
            </button>
          </div>

          {errorStatus && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg flex items-start gap-2.5 text-xs text-rose-300 mt-2 text-left">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <p>{errorStatus}</p>
            </div>
          )}
        </div>

        {/* Output Panel */}
        <div className="lg:col-span-7">
          {troubleMarkdown ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl flex flex-col h-full min-h-[500px]">
              <div className="bg-slate-950 p-4 border-b border-slate-850 flex items-center justify-between">
                <span className="text-[10px] uppercase font-mono tracking-wider font-extrabold text-teal-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  LITERATURE-GROUNDED DIAGNOSTIC REPORT
                </span>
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
                    title="Download Report File"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download File
                  </button>
                </div>
              </div>
              <div className="p-6 overflow-y-auto leading-relaxed markdown-body text-slate-300 font-sans text-xs max-h-[550px] overflow-x-hidden text-left">
                {structuredResponse ? (
                  <AIResponseRenderer response={structuredResponse} />
                ) : (
                  <MarkdownRenderer>{troubleMarkdown}</MarkdownRenderer>
                )}
                <CitationStrip citations={troubleCitations} />
              </div>
            </div>
          ) : (
            <div className="bg-slate-900/40 border border-dashed border-slate-800 h-full min-h-[500px] flex flex-col items-center justify-center p-8 text-center rounded-xl">
              <HelpCircle className="w-12 h-12 text-slate-700 mb-3" />
              <h4 className="text-sm font-bold text-slate-400">Diagnostic Canvas Ready</h4>
              <p className="text-slate-500 text-xs max-w-sm mt-1">
                Select one of the incident templates above inside the red-topped presets bar or input manual laboratory symptoms and hit 'Run Advanced AI Diagnosis' to view evidence-based literature guides.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
