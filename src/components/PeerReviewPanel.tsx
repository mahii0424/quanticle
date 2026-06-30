import React, { useState } from "react";
import {
  Sparkles, RefreshCw, AlertCircle, CheckCircle, ExternalLink,
  ChevronDown, ChevronUp, Award, BookOpen, ShieldCheck
} from "lucide-react";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import TrustBadge, { getTrustLevelFromClaims } from "./TrustBadge";

interface PeerReviewResult {
  review: string;
  scores: {
    originality: number;
    methodology: number;
    clarity: number;
    significance: number;
    overall: number;
  };
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
  verified_claims?: Array<{ claim: string; verdict: string; pmid: string | null; citation: string | null }>;
}

const PEER_REVIEW_PERSONAS = [
  {
    id: "nature",
    name: "Nature",
    shortName: "Nature",
    tier: "Elite",
    color: "text-emerald-400",
    bg: "bg-emerald-950/30",
    border: "border-emerald-600/30",
    description: "Demanding: expects groundbreaking mechanistic insight, clean statistics, and broad interdisciplinary impact.",
  },
  {
    id: "cell",
    name: "Cell",
    shortName: "Cell",
    tier: "Elite",
    color: "text-purple-400",
    bg: "bg-purple-950/30",
    border: "border-purple-600/30",
    description: "Molecular rigor: insists on complete mechanistic evidence, proper controls, and reproducible data.",
  },
  {
    id: "science",
    name: "Science",
    shortName: "Science",
    tier: "Elite",
    color: "text-blue-400",
    bg: "bg-blue-950/30",
    border: "border-blue-600/30",
    description: "Broad impact focus: prioritizes generalizable discoveries with clear real-world implications and strong quantitative support.",
  },
  {
    id: "plos_one",
    name: "PLOS ONE",
    shortName: "PLOS ONE",
    tier: "Standard",
    color: "text-amber-400",
    bg: "bg-amber-950/30",
    border: "border-amber-600/30",
    description: "Technically sound: emphasizes methodological validity and ethical compliance over perceived novelty.",
  },
  {
    id: "isef",
    name: "ISEF",
    shortName: "ISEF",
    tier: "Student",
    color: "text-cyan-400",
    bg: "bg-cyan-950/30",
    border: "border-cyan-600/30",
    description: "Student-friendly: evaluates creativity, scientific method adherence, and presentation quality for fair projects.",
  },
  {
    id: "general",
    name: "General Review",
    shortName: "General",
    tier: "Standard",
    color: "text-slate-400",
    bg: "bg-slate-800/30",
    border: "border-slate-600/30",
    description: "Balanced assessment: provides constructive feedback on all aspects of the manuscript.",
  },
];

interface PeerReviewPanelProps {
  paperText: string;
  paperTitle: string;
  paperId: string;
  onClose: () => void;
}

export default function PeerReviewPanel({ paperText, paperTitle, paperId, onClose }: PeerReviewPanelProps) {
  const { accessToken } = useAuth();
  const [selectedPersona, setSelectedPersona] = useState(PEER_REVIEW_PERSONAS[5]); // Default: General
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PeerReviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedSection, setExpandedSection] = useState<string | null>("scores");

  const handleRunReview = async () => {
    if (paperText.length < 100) {
      setError("Paper text is too short for meaningful review (min 100 characters).");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetchWithErrorHandling<any>("/api/ai/peer-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paperText,
          title: paperTitle,
          reviewer_persona: selectedPersona.id,
        }),
      }, accessToken);

      if (!res.success) throw new Error(res.userMessage);

      // Also run claim verification on the paper text
      let verifiedClaims: any[] = [];
      try {
        const verifyRes = await fetchWithErrorHandling<{ verifiedClaims: any[] }>("/api/ai/pipeline/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ draftText: paperText.slice(0, 5000) }),
        }, accessToken);
        if (verifyRes.success && verifyRes.data.verifiedClaims) {
          verifiedClaims = verifyRes.data.verifiedClaims;
        }
      } catch { /* claim verification is optional */ }

      const data = res.data;
      setResult({
        review: data.review || data.feedback || "",
        scores: data.scores || { originality: 0, methodology: 0, clarity: 0, significance: 0, overall: 0 },
        strengths: data.strengths || [],
        weaknesses: data.weaknesses || [],
        suggestions: data.suggestions || [],
        verified_claims: verifiedClaims,
      });
    } catch (err: any) {
      setError(err.message || "Peer review failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 8) return "text-emerald-400";
    if (score >= 6) return "text-amber-400";
    if (score >= 4) return "text-orange-400";
    return "text-red-400";
  };

  const getScoreBg = (score: number) => {
    if (score >= 8) return "bg-emerald-500/10 border-emerald-500/30";
    if (score >= 6) return "bg-amber-500/10 border-amber-500/30";
    if (score >= 4) return "bg-orange-500/10 border-orange-500/30";
    return "bg-red-500/10 border-red-500/30";
  };

  const trustLevel = result?.verified_claims
    ? getTrustLevelFromClaims(result.verified_claims)
    : 'unverified';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#0A1628] border-2 border-[#1A3347] rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="bg-[#071420] p-5 border-b border-[#1A3347] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <Award className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-white font-display">Peer Review Simulator</h3>
              <p className="text-[10px] text-[#7BA3B8] font-mono truncate max-w-md">{paperTitle}</p>
            </div>
          </div>
          <button onClick={onClose} className="px-3 py-1.5 bg-[#1A3347] hover:bg-[#2A3347] text-white text-xs rounded-lg transition-colors cursor-pointer">
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Persona Selector */}
          <div>
            <label className="text-[9px] font-mono font-bold uppercase tracking-widest text-[#3D6478] block mb-2">
              Select Reviewer Persona
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {PEER_REVIEW_PERSONAS.map((persona) => (
                <button
                  key={persona.id}
                  onClick={() => setSelectedPersona(persona)}
                  className={`p-2.5 border text-left transition-all cursor-pointer ${
                    selectedPersona.id === persona.id
                      ? `${persona.bg} ${persona.border} ring-1 ring-offset-1 ring-offset-[#0A1628] ${persona.color}`
                      : "bg-[#020B12] border-[#1A3347] hover:border-[#3D6478] text-[#7BA3B8]"
                  }`}
                >
                  <span className={`text-[10px] font-black font-mono uppercase ${selectedPersona.id === persona.id ? persona.color : "text-slate-400"}`}>
                    {persona.shortName}
                  </span>
                  <span className={`block text-[8px] font-mono uppercase ${persona.color}`}>{persona.tier}</span>
                </button>
              ))}
            </div>
            <p className="text-[9px] text-[#3D6478] font-mono mt-1.5 leading-relaxed">
              {selectedPersona.description}
            </p>
          </div>

          {/* Run Button */}
          <button
            onClick={handleRunReview}
            disabled={loading || paperText.length < 100}
            className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 disabled:bg-amber-500/30 text-slate-950 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            {loading ? (
              <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Running {selectedPersona.shortName} Review...</>
            ) : (
              <><Sparkles className="w-3.5 h-3.5" /> Run {selectedPersona.shortName} Peer Review</>
            )}
          </button>

          {error && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-start gap-2 rounded-lg">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Results */}
          {result && (
            <div className="space-y-4 animate-fade-in">
              {/* TrustBadge */}
              <TrustBadge
                level={trustLevel}
                verifiedCount={result.verified_claims?.filter(c => c.verdict === 'supported').length || 0}
                totalCount={result.verified_claims?.length || 0}
                tooltip="Claims verified against PubMed literature"
              />

              {/* Score Cards */}
              <div className="grid grid-cols-5 gap-2">
                {[
                  { key: "originality", label: "Originality" },
                  { key: "methodology", label: "Methodology" },
                  { key: "clarity", label: "Clarity" },
                  { key: "significance", label: "Significance" },
                  { key: "overall", label: "Overall" },
                ].map(({ key, label }) => {
                  const score = result.scores[key as keyof typeof result.scores] || 0;
                  return (
                    <div key={key} className={`text-center p-2 border rounded-lg ${getScoreBg(score)}`}>
                      <div className={`text-lg font-black font-mono ${getScoreColor(score)}`}>
                        {score}/10
                      </div>
                      <div className="text-[8px] font-mono text-slate-500 uppercase mt-0.5">{label}</div>
                    </div>
                  );
                })}
              </div>

              {/* Overall Score bar */}
              <div className="bg-[#020B12] border border-[#1A3347] rounded-lg p-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[9px] font-mono font-bold text-slate-400 uppercase">Overall Score</span>
                  <span className={`text-xs font-black font-mono ${getScoreColor(result.scores.overall)}`}>
                    {result.scores.overall}/10
                  </span>
                </div>
                <div className="w-full h-2 bg-[#1A3347] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${
                      result.scores.overall >= 7 ? "bg-emerald-500" : result.scores.overall >= 5 ? "bg-amber-500" : "bg-red-500"
                    }`}
                    style={{ width: `${result.scores.overall * 10}%` }}
                  />
                </div>
              </div>

              {/* Sections */}
              {[
                { id: "review", label: "Full Review", content: result.review },
                { id: "strengths", label: "Strengths", items: result.strengths },
                { id: "weaknesses", label: "Weaknesses", items: result.weaknesses },
                { id: "suggestions", label: "Suggestions", items: result.suggestions },
              ].map((section) => (
                <div key={section.id} className="bg-[#020B12] border border-[#1A3347] rounded-lg overflow-hidden">
                  <button
                    onClick={() => setExpandedSection(expandedSection === section.id ? null : section.id)}
                    className="w-full flex items-center justify-between p-3 text-left hover:bg-[#0C1F30]/50 transition-colors cursor-pointer"
                  >
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#00C2A8]">
                      {section.label}
                    </span>
                    {expandedSection === section.id ? <ChevronUp className="w-3 h-3 text-slate-400" /> : <ChevronDown className="w-3 h-3 text-slate-400" />}
                  </button>
                  {expandedSection === section.id && (
                    <div className="px-3 pb-3 space-y-1.5">
                      {'content' in section && section.content && (
                        <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">{section.content}</p>
                      )}
                      {'items' in section && section.items && (
                        <ul className="space-y-1">
                          {section.items.map((item, i) => (
                            <li key={i} className="text-[11px] text-slate-400 flex items-start gap-2 leading-relaxed">
                              <span className={`mt-0.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                                section.id === "strengths" ? "bg-emerald-500" : section.id === "weaknesses" ? "bg-red-500" : "bg-amber-500"
                              }`} />
                              {item}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {/* Verified Claims */}
              {result.verified_claims && result.verified_claims.length > 0 && (
                <div className="bg-[#020B12] border border-[#1A3347] rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
                    <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-teal-400">
                      Verified Claims ({result.verified_claims.length})
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {result.verified_claims.map((claim, i) => (
                      <div key={i} className="flex items-start gap-2 text-[10px]">
                        <span className={`w-1.5 h-1.5 rounded-full mt-1 shrink-0 ${
                          claim.verdict === 'supported' ? 'bg-emerald-500' : claim.verdict === 'partial' ? 'bg-amber-500' : 'bg-red-500'
                        }`} />
                        <span className="text-slate-400 line-clamp-2">{claim.claim}</span>
                        {claim.pmid && (
                          <a
                            href={`https://pubmed.ncbi.nlm.nih.gov/${claim.pmid}/`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-teal-500 hover:text-teal-300 shrink-0 inline-flex items-center gap-0.5"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
