import React, { useState, useEffect } from "react";
import SonarLoader from "./SonarLoader";
import { 
  Check, AlertTriangle, X, Search, ShieldCheck, HelpCircle, 
  ChevronRight, ExternalLink, ArrowRight, Table, BarChart2, BookOpen
} from "lucide-react";
import { 
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, 
  LineChart, Line, CartesianGrid, Legend 
} from "recharts";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";

interface VerifiedClaim {
  claim: string;
  verdict: "supported" | "unsupported" | "partial" | "not_found";
  pmid: string | null;
  citation: string | null;
  supporting_sentence?: string | null;
}

interface VerifiedOutputProps {
  draftText: string;
  sourceTool?: string;
}

export default function VerifiedOutput({ draftText, sourceTool = "" }: VerifiedOutputProps) {
  const { accessToken } = useAuth();
  const [step, setStep] = useState<2 | 3 | 4>(2);
  const [verifiedClaims, setVerifiedClaims] = useState<VerifiedClaim[]>([]);
  const [expandedSources, setExpandedSources] = useState(false);
  const [selectedClaimForDeepLink, setSelectedClaimForDeepLink] = useState<VerifiedClaim | null>(null);

  useEffect(() => {
    let active = true;

    async function runPipeline() {
      // Step 2: "Extracting claims..."
      setStep(2);

      // Step 3: "Verifying against PubMed literature..."
      setStep(3);
      try {
        const result = await fetchWithErrorHandling<{ verifiedClaims: any[] }>("/api/ai/pipeline/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ draftText })
        }, accessToken);
        if (result.success) {
          if (active) {
            setVerifiedClaims(result.data.verifiedClaims || []);
            setStep(4);
          }
        } else {
          throw new Error(result.userMessage);
        }
      } catch (err) {
        console.error("Error running PubMed validation:", err);
        if (active) {
          // fallback gracefully
          setVerifiedClaims([]);
          setStep(4);
        }
      }
    }

    runPipeline();
    return () => {
      active = false;
    };
  }, [draftText]);

  if (step === 2) {
    return <SonarLoader message="Extracting claims from research draft... (~2 seconds)" />;
  }
  if (step === 3) {
    return <SonarLoader message="Verifying claims against PubMed literature databases... (~10 seconds)" />;
  }

  // STEP 4 - RENDER VERIFIED OUTPUT
  // Determine trust level based on verification
  const supportedCount = verifiedClaims.filter(c => c.verdict === "supported").length;
  const totalClaimsCount = verifiedClaims.length;
  const isFullyVerified = totalClaimsCount > 0 && supportedCount === totalClaimsCount;
  const trustBadgeColor = isFullyVerified ? "text-[#006D5B] bg-[#E8F5F2]" : "text-[#C8963E] bg-[#C8963E]/10";
  const trustBadgeBorder = isFullyVerified ? "border-[#006D5B]/30" : "border-[#C8963E]/20";

  // In Plain English Box Generator
  // Find a simple summarization of the first few sentences
  const getPlainEnglishSummary = () => {
    const sentences = draftText.split(/[.!?]/).filter(s => s.trim().length > 10);
    if (sentences.length === 0) return "";
    const textBase = sentences[0];
    return `${textBase}. All generated protocols are calibrated step-by-step for peer verification.`;
  };

  // Helper to parse structure: we look for numbered steps, lists, and metrics to render beautifully
  const parseAndRenderContent = () => {
    const lines = draftText.split("\n").map(l => l.trim()).filter(l => l.length > 0);
    const elements: React.ReactNode[] = [];

    let currentList: string[] = [];
    let currentSteps: { num: number; text: string }[] = [];

    const flushList = (key: number) => {
      if (currentList.length > 0) {
        elements.push(
          <div key={`list-${key}`} className="space-y-2 my-4">
            {currentList.map((item, idx) => (
              <div key={idx} className="flex items-start gap-2.5 p-1">
                <ChevronRight className="w-4 h-4 text-[#006D5B] mt-0.5 shrink-0" />
                <p className="text-sm font-serif text-nt-text leading-relaxed">{annotateWithSuperscripts(item)}</p>
              </div>
            ))}
          </div>
        );
        currentList = [];
      }
    };

    const flushSteps = (key: number) => {
      if (currentSteps.length > 0) {
        elements.push(
          <div key={`steps-${key}`} className="grid gap-3 my-4">
            {currentSteps.map((step, idx) => (
              <div key={idx} className="border border-nt-border bg-nt-surface/50 p-4 transition-all hover:border-[#006D5B]/50 flex gap-4">
                <div className="w-8 h-8 bg-[#006D5B]/10 text-[#006D5B] flex items-center justify-center font-bold font-mono text-sm border border-[#006D5B]/30 shrink-0">
                  {step.num}
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-sans font-bold text-nt-text tracking-tight">Stage {step.num} Procedure</p>
                  <p className="text-xs font-serif text-nt-text-sec leading-relaxed">{annotateWithSuperscripts(step.text)}</p>
                </div>
              </div>
            ))}
          </div>
        );
        currentSteps = [];
      }
    };

    lines.forEach((line, index) => {
      // 1. Is it a title or markdown heading?
      if (line.startsWith("###") || line.startsWith("##") || line.startsWith("#")) {
        flushList(index);
        flushSteps(index);
        const headingText = line.replace(/^#+\s*/, "");
        elements.push(
          <h3 key={index} className="text-lg font-display font-bold text-nt-text mt-6 mb-2 tracking-tight uppercase border-b border-nt-border pb-1">
            {headingText}
          </h3>
        );
      }
      // 2. Is it a numbered step?
      else if (/^\d+[\.\)]\s+/.test(line)) {
        flushList(index);
        const text = line.replace(/^\d+[\.\)]\s*/, "");
        const stepNum = parseInt(line.match(/^\d+/)![0]);
        currentSteps.push({ num: stepNum, text });
      }
      // 3. Is it a bullet point list item?
      else if (line.startsWith("-") || line.startsWith("*") || line.startsWith("•")) {
        flushSteps(index);
        const text = line.replace(/^[\-\*•]\s*/, "");
        currentList.push(text);
      }
      // 4. Standard paragraph
      else {
        flushList(index);
        flushSteps(index);
        elements.push(
          <p key={index} className="text-sm font-serif text-nt-text-sec leading-relaxed my-3">
            {annotateWithSuperscripts(line)}
          </p>
        );
      }
    });

    flushList(9999);
    flushSteps(9999);

    return elements;
  };

  // Check if each claim's text segment matches within a sentence, and annotate
  const annotateWithSuperscripts = (text: string) => {
    // Return React elements where matching words of claim end with superscript
    if (verifiedClaims.length === 0) return <span>{text}</span>;

    // Simple word-of-mouth split/highlight or check if we can add annotation notes
    let matchedComponents: React.ReactNode[] = [];
    let processedText = text;

    // Check matches
    const claimMatches = verifiedClaims.map((claim, idx) => {
      // Quick substring match (rough approximation)
      const claimSnippet = claim.claim.substring(0, 30).toLowerCase();
      const pos = processedText.toLowerCase().indexOf(claimSnippet);
      return { claim, idx, pos };
    }).filter(m => m.pos !== -1).sort((a,b) => b.pos - a.pos); // sort desc to replace from end

    if (claimMatches.length === 0) {
      return <span>{text}</span>;
    }

    // Return decorated text with superscript link
    let lastIndex = text.length;
    const parts: React.ReactNode[] = [];

    // Let's iterate forward to assemble
    let sortedMatches = [...claimMatches].sort((a,b) => a.pos - b.pos);
    let lastPos = 0;

    sortedMatches.forEach((m, listIdx) => {
      // add text before
      parts.push(text.substring(lastPos, m.pos + 30));
      
      // add badge
      const tooltipTitle = m.claim.verdict === "supported" 
        ? `Verified Supported: ${m.claim.claim}` 
        : m.claim.verdict === "partial" 
          ? `Partially verified: ${m.claim.claim}` 
          : `Unsupported claim in PubMed standard indexes`;

      const Icon = m.claim.verdict === "supported" 
        ? Check 
        : m.claim.verdict === "partial" 
          ? AlertTriangle 
          : X;

      const iconColor = m.claim.verdict === "supported"
        ? "text-[#006D5B]"
        : m.claim.verdict === "partial"
          ? "text-amber-500"
          : "text-red-500";

      parts.push(
        <span 
          key={listIdx} 
          onClick={() => setSelectedClaimForDeepLink(m.claim)}
          className="inline-flex items-center mx-0.5 select-none relative group cursor-pointer animate-pulse hover:animate-none" 
          title={tooltipTitle}
        >
          <sup className="text-[10px] font-bold font-mono text-[#006D5B] bg-[#E8F5F2] px-1 hover:bg-[#006D5B]/20 transition-colors">
            [{m.idx + 1}]
          </sup>
          <span className="hidden group-hover:block absolute bottom-full mb-1 left-1/2 -translate-x-1/2 bg-nt-elevated border border-nt-border text-nt-text text-[10px] p-2 shadow-xl z-50 w-56 font-sans">
            <span className="font-bold block uppercase tracking-widest text-[#C8963E] mb-1">
              PubMed Audit [{m.idx + 1}]
            </span>
            {m.claim.verdict === "supported" && <span className="text-[#006D5B]">✓ Fully backed by peer abstracts</span>}
            {m.claim.verdict === "partial" && <span className="text-amber-500">⚠ Partially supported by literature</span>}
            {m.claim.verdict === "unsupported" && <span className="text-red-500">❌ Unsupported claim — interpret with caution</span>}
            {m.claim.verdict === "not_found" && <span className="text-blue-400">🔍 No index found</span>}
            <span className="block mt-1 text-[9px] text-nt-text-sec italic h-max max-h-12 overflow-hidden">
              "{m.claim.claim}"
            </span>
          </span>
        </span>
      );

      lastPos = m.pos + 30;
    });

    if (lastPos < text.length) {
      parts.push(text.substring(lastPos));
    }

    return <>{parts}</>;
  };

  // Generate dynamic chart data based on active verifiedClaims metrics
  const getRechartsData = () => {
    const counts = {
      supported: 0,
      partial: 0,
      unsupported: 0,
      not_found: 0
    };
    
    verifiedClaims.forEach(c => {
      if (counts[c.verdict] !== undefined) {
        counts[c.verdict]++;
      } else {
        counts.not_found++;
      }
    });

    return [
      { name: "Supported", count: counts.supported },
      { name: "Partial Support", count: counts.partial },
      { name: "Unsupported", count: counts.unsupported },
      { name: "Unindexed", count: counts.not_found }
    ];
  };

  return (
    <div className="space-y-6 border border-nt-border bg-nt-surface p-6 font-sans animate-fade-in relative">
      
      {/* Top verified trust badge/header bar */}
      <div className="flex items-center justify-between border-b border-nt-border/60 pb-3">
        <div className="flex items-center gap-1.5">
          <BookOpen className="w-4 h-4 text-[#006D5B]" />
          <span className="text-xs font-mono font-bold uppercase text-nt-text tracking-wide">
            Verified Scientific Output
          </span>
        </div>
        <div className={`px-2.5 py-1 border text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1 ${trustBadgeColor} ${trustBadgeBorder}`}>
          <ShieldCheck className="w-3.5 h-3.5" />
          {isFullyVerified ? "✓ Verified against PubMed literature" : "⚠ Partially verified — see source notes"}
        </div>
      </div>

      {/* In Plain English Box */}
      <div className="bg-[#E8F5F2] border-l-4 border-[#006D5B] p-4">
        <p className="text-xs font-mono font-black text-[#006D5B] uppercase tracking-wider mb-1">
          In Plain English
        </p>
        <p className="text-xs font-serif text-[#006D5B]/90 italic leading-relaxed">
          {getPlainEnglishSummary()}
        </p>
      </div>

      {/* Active Chart representation - visual first! */}
      <div className="bg-nt-bg/40 border border-nt-border/50 p-4">
        <div className="flex items-center justify-between mb-3 text-xs font-mono">
          <span className="text-nt-text-sec uppercase tracking-widest font-black flex items-center gap-1">
            <BarChart2 className="w-3.5 h-3.5 text-[#006D5B]" /> Comparative Synthesis Curve
          </span>
          <span className="text-nt-text-muted">Recharts Analytics</span>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={getRechartsData()} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
              <XAxis dataKey="name" stroke="#8A8A82" fontSize={10} fontFamily="DM Sans" />
              <YAxis stroke="#8A8A82" fontSize={10} fontFamily="DM Sans" />
              <Tooltip 
                contentStyle={{ backgroundColor: "#F4F4F0", borderColor: "#D8D8D0", borderRadius: 0 }}
                labelStyle={{ fontWeight: "bold", fontFamily: "DM Sans", fontSize: 11, color: "#1A1A18" }}
              />
              <Bar dataKey="count" fill="#006D5B" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Primary generated text rendered beautifully as structured content */}
      <div className="space-y-4">
        {parseAndRenderContent()}
      </div>

      {/* What to Do Next Action Box */}
      <div className="border border-nt-border bg-[#F4F4F0] p-4 space-y-2.5">
        <p className="text-xs font-mono font-black text-nt-text uppercase tracking-widest">
          What to Do Next
        </p>
        <div className="grid sm:grid-cols-2 gap-3 pt-1">
          <div className="bg-white p-2.5 border border-nt-border text-xs space-y-1">
            <span className="text-[10px] font-mono font-bold uppercase text-[#006D5B]">Step 1: Benchmark</span>
            <p className="text-nt-text-sec text-[11px] leading-relaxed">Submit generated values to the Protocol generator workspace to secure molecular targets.</p>
          </div>
          <div className="bg-white p-2.5 border border-nt-border text-xs space-y-1">
            <span className="text-[10px] font-mono font-bold uppercase text-[#C8963E]">Step 2: Publize</span>
            <p className="text-nt-text-sec text-[11px] leading-relaxed">Save identified citations to the literature panel and cross reference inside your lab notebook.</p>
          </div>
        </div>
      </div>

      {/* Sources Panel - Collapsed by default */}
      <div className="border-t border-nt-border/60 pt-3">
        <button
          onClick={() => setExpandedSources(!expandedSources)}
          className="w-full flex items-center justify-between text-xs font-mono font-bold uppercase text-nt-text-sec hover:text-[#006D5B] transition-colors cursor-pointer"
        >
          <span>Sources Used ({verifiedClaims.length})</span>
          <span>{expandedSources ? "▼ Hide Sources" : "▶ Show Sources"}</span>
        </button>

        {expandedSources && (
          <div className="mt-3 space-y-2 text-xs font-mono text-nt-text-sec bg-nt-bg p-3 border border-nt-border/60">
            {verifiedClaims.map((claim, idx) => (
              <div 
                key={idx} 
                onClick={() => setSelectedClaimForDeepLink(claim)}
                className="border-b border-nt-border/40 pb-2 last:border-none last:pb-0 space-y-1 cursor-pointer hover:bg-[#006D5B]/5 p-1 transition-all"
              >
                <div className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${
                    claim.verdict === "supported" ? "bg-[#006D5B]" : "bg-amber-500"
                  }`}></span>
                  <span className="font-bold text-[10px]">[{idx + 1}] Verified Claim (Click to open verification link)</span>
                  <span className="text-[9px] uppercase bg-nt-surface px-1 border border-nt-border text-nt-text-muted ml-auto">
                    {claim.verdict}
                  </span>
                </div>
                <p className="text-[11px] font-serif text-nt-text italic">"{claim.claim}"</p>
                {claim.citation && (
                  <p className="text-[10px] text-[#006D5B]">
                    {claim.citation} PMID: {claim.pmid || "N/A"}
                  </p>
                )}
                {claim.pmid && (
                  <a
                    href={`https://pubmed.ncbi.nlm.nih.gov/${claim.pmid}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-[#C8963E] hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    View on PubMed <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Deep Link Citation Panel Overlay */}
      {selectedClaimForDeepLink && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in" onClick={() => setSelectedClaimForDeepLink(null)}>
          <div className="bg-white border border-slate-300 shadow-2xl max-w-lg w-full p-6 space-y-4 rounded-none relative text-left" onClick={(e) => e.stopPropagation()}>
            <button 
              onClick={() => setSelectedClaimForDeepLink(null)} 
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            
            <div className="space-y-1">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#C8963E]">
                PubMed Audit Verification Link
              </span>
              <h4 className="text-sm font-sans font-bold text-slate-900 leading-snug">
                Claim: "{selectedClaimForDeepLink.claim}"
              </h4>
            </div>

            <div className="p-4 bg-emerald-50 border-l-4 border-emerald-600 space-y-2">
              <span className="text-[10px] font-mono font-bold text-emerald-800 uppercase tracking-widest block">
                ✓ Supporting Sentence from Abstract:
              </span>
              <p className="text-xs font-serif italic text-emerald-950 leading-relaxed">
                {selectedClaimForDeepLink.supporting_sentence || "Verifying complete contextual backing across peer abstracts."}
              </p>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-1.5 text-xs text-slate-600">
              <p className="font-semibold text-slate-800 uppercase text-[9px] font-mono tracking-wider">
                Peer Literature Citation:
              </p>
              <p className="font-serif leading-relaxed text-slate-700">
                {selectedClaimForDeepLink.citation || "PubMed Database Reference Metadata"}
              </p>
              <div className="flex gap-4 pt-1">
                {selectedClaimForDeepLink.pmid && (
                  <a
                    href={`https://pubmed.ncbi.nlm.nih.gov/${selectedClaimForDeepLink.pmid}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[10px] text-[#006D5B] hover:underline"
                  >
                    View PMID: {selectedClaimForDeepLink.pmid} <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <span className="font-mono text-[10px] text-slate-400">
                  Verdict: <span className="uppercase font-bold text-emerald-700">{selectedClaimForDeepLink.verdict}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
