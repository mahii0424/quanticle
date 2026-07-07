import React, { useState } from "react";
import {
  Sparkles,
  RefreshCw,
  AlertCircle,
  Target,
  FolderGit,
  CheckCircle,
  Lightbulb,
  BookOpen,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  Crosshair,
  Layers,
} from "lucide-react";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";

interface ResearchQuestion {
  question: string;
  feasibility: number;
  novelty: number;
  impact: number;
  methods: string;
  citation_context: string;
  pmid: string | null;
}

// Small bracket-cornered dial readout — replaces the generic rounded-pill score badge.
function ScoreDial({ label, value, symbol }: { label: string; value: number; symbol: string }) {
  const tone = value >= 4 ? "text-[#a3e635] border-[#a3e635]/40" : value >= 3 ? "text-[#c4b5fd] border-[#c4b5fd]/30" : "text-nt-text-muted border-nt-border";
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 border font-mono text-[12px] font-bold ${tone}`}>
      {symbol} {value}/5 {label}
    </span>
  );
}

export default function ResearchQuestionGenerator() {
  const { accessToken } = useAuth();
  const [topic, setTopic] = useState("");
  const [goal, setGoal] = useState("");
  const [loading, setLoading] = useState(false);
  const [creatingProject, setCreatingProject] = useState<number | null>(null);
  const [questions, setQuestions] = useState<ResearchQuestion[]>([]);
  const [citations, setCitations] = useState<any[]>([]);
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expandedSet, setExpandedSet] = useState<Set<number>>(new Set());
  const [projectCreated, setProjectCreated] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!topic.trim()) {
      setError("Please enter a research topic or area of interest.");
      return;
    }
    setLoading(true);
    setError(null);
    setQuestions([]);
    setCitations([]);
    setFollowUps([]);
    setProjectCreated(null);
    setExpandedSet(new Set());

    try {
      const result = await fetchWithErrorHandling<{
        questions: ResearchQuestion[];
        citations: any[];
        follow_up_questions: string[];
      }>(
        "/api/ai/research-questions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic: topic.trim(), goal: goal.trim() || undefined }),
        },
        accessToken || undefined
      );

      if (!result.success) {
        throw new Error(result.userMessage);
      }

      setQuestions(result.data.questions || []);
      setCitations(result.data.citations || []);
      setFollowUps(result.data.follow_up_questions || []);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to generate research questions. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProject = async (question: ResearchQuestion, index: number) => {
    setCreatingProject(index);
    setProjectCreated(null);
    try {
      const result = await fetchWithErrorHandling<{ project: any }>(
        "/api/projects/from-question",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: question.question,
            topic: topic.trim(),
          }),
        },
        accessToken || undefined
      );

      if (!result.success) {
        throw new Error(result.userMessage);
      }

      setProjectCreated(question.question.slice(0, 80));
      setTimeout(() => setProjectCreated(null), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to create project.");
    } finally {
      setCreatingProject(null);
    }
  };

  const toggleExpand = (index: number) => {
    setExpandedSet(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const allExpanded = expandedSet.size === questions.length && questions.length > 0;

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedSet(new Set());
    } else {
      setExpandedSet(new Set(questions.map((_, i) => i)));
    }
  };

  const citationMap = new Map(citations.map((c: any) => [c.pmid, c]));

  return (
    <div className="space-y-6 animate-fade-in text-left">
      {/* Console header — brass corner brackets instead of a generic card */}
      <div className="relative border border-nt-border bg-nt-surface px-6 py-5">
        <span className="absolute -top-px -left-px w-3 h-3 border-t-2 border-l-2 border-[#a3e635]" />
        <span className="absolute -top-px -right-px w-3 h-3 border-t-2 border-r-2 border-[#a3e635]" />
        <span className="absolute -bottom-px -left-px w-3 h-3 border-b-2 border-l-2 border-[#a3e635]" />
        <span className="absolute -bottom-px -right-px w-3 h-3 border-b-2 border-r-2 border-[#a3e635]" />
        <p className="text-[13px] font-mono font-bold tracking-widest text-[#a3e635] flex items-center gap-1.5 mb-1.5">
          <Lightbulb className="w-3 h-3" /> Module — Research Questions
        </p>
        <h2 className="text-2xl font-black text-nt-text font-display tracking-tight">
          Question Generator
        </h2>
        <p className="text-nt-text-sec text-sm mt-1 leading-relaxed max-w-2xl">
          Generate ten novel, scored research questions with cited evidence from PubMed — ranked on feasibility, novelty, and impact. Convert your strongest lead into a full project in one click.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Input Panel */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-nt-surface border border-nt-border p-5 space-y-4 h-fit">
            <div className="pb-3 border-b border-nt-border">
              <h3 className="font-bold text-nt-text text-[13px] font-mono tracking-widest flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-[#a3e635]" />
                Research Parameters
              </h3>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-[13px] font-mono font-bold text-nt-text-muted mb-1.5">
                  01 · Research Topic or Area <span className="text-rose-400">*</span>
                </label>
                <textarea
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. The effect of microplastics on marine bacterial communities"
                  rows={3}
                  className="w-full bg-nt-bg border border-nt-border p-2.5 text-nt-text placeholder-nt-text-muted focus:outline-none focus:border-[#a3e635]/60 text-sm font-sans leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-[13px] font-mono font-bold text-nt-text-muted mb-1.5">
                  02 · Research Goal <span className="normal-case text-nt-text-muted">(optional)</span>
                </label>
                <textarea
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="e.g. I want to design a science fair project that tests how plastic particles affect ocean bacteria growth"
                  rows={2}
                  className="w-full bg-nt-bg border border-nt-border p-2.5 text-nt-text placeholder-nt-text-muted focus:outline-none focus:border-[#a3e635]/60 text-sm font-sans leading-relaxed"
                />
              </div>

              <button
                onClick={handleGenerate}
                disabled={loading || !topic.trim()}
                className="w-full py-2.5 bg-[#a3e635] hover:bg-[#b3ef52] disabled:opacity-30 text-[#0a080f] font-black text-sm tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Generating Questions...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate Research Questions
                  </>
                )}
              </button>
            </div>

            {error && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-sm text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Project Created Success */}
          {projectCreated && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-300 flex items-center gap-2 animate-fade-in">
              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Project created: "{projectCreated}..."</span>
            </div>
          )}

          {/* Follow-up questions */}
          {followUps.length > 0 && (
            <div className="bg-nt-surface border border-nt-border p-4 space-y-2">
              <h4 className="text-[12px] font-mono font-bold tracking-widest text-[#a3e635] flex items-center gap-1.5">
                <TrendingUp className="w-3 h-3" />
                Follow-Up Questions
              </h4>
              <ul className="space-y-1.5">
                {followUps.map((q, i) => (
                  <li key={i} className="text-[14px] text-nt-text-sec font-sans pl-3 border-l-2 border-[#a3e635]/30 leading-relaxed">
                    {q}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Citations */}
          {citations.length > 0 && (
            <div className="bg-nt-surface border border-nt-border p-4 space-y-2">
              <h4 className="text-[12px] font-mono font-bold tracking-widest text-[#c4b5fd] flex items-center gap-1.5">
                <BookOpen className="w-3 h-3" />
                Cited Sources ({citations.length})
              </h4>
              <ul className="space-y-1 max-h-40 overflow-y-auto">
                {citations.map((c: any, i: number) => (
                  <li key={i} className="text-[13px] text-nt-text-muted font-sans leading-relaxed">
                    <a
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#c4b5fd] transition-colors inline-flex items-center gap-1"
                    >
                      {c.title || `PMID ${c.pmid}`}
                      <ExternalLink className="w-2.5 h-2.5 inline" />
                    </a>
                    <span className="block text-[12px] text-nt-text-muted/70">{c.authors} ({c.year})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Results Panel */}
        <div className="lg:col-span-8">
          {questions.length > 0 ? (
            <div className="space-y-3">
              {/* Controls bar */}
              <div className="flex items-center justify-between bg-nt-surface border border-nt-border px-4 py-2">
                <span className="text-[13px] font-mono font-bold text-nt-text-muted tracking-widest">
                  <span className="text-[#a3e635]">{questions.length}</span> Questions Generated
                </span>
                <button
                  onClick={toggleExpandAll}
                  className="text-[12px] font-mono font-bold text-nt-text-muted hover:text-nt-text transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Layers className="w-3 h-3" />
                  {allExpanded ? "Collapse All" : "Expand All"}
                </button>
              </div>

              {/* Questions List */}
              {questions.map((q, i) => (
                <div
                  key={i}
                  className="bg-nt-surface border border-nt-border hover:border-[#a3e635]/40 transition-all overflow-hidden"
                >
                  {/* Question Header */}
                  <button
                    onClick={() => toggleExpand(i)}
                    className="w-full flex items-start gap-3 p-4 text-left cursor-pointer hover:bg-nt-elevated/40 transition-colors"
                  >
                    <span className="w-6 h-6 bg-[#a3e635]/10 border border-[#a3e635]/40 text-[#a3e635] flex items-center justify-center text-[13px] font-bold font-mono shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-base font-semibold text-nt-text leading-snug">
                        {q.question}
                      </p>
                      {/* Score dials */}
                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                        <ScoreDial label="Feasibility" value={q.feasibility} symbol="" />
                        <ScoreDial label="Novelty" value={q.novelty} symbol="" />
                        <ScoreDial label="Impact" value={q.impact} symbol="●" />
                        {q.pmid && (
                          <a
                            href={`https://pubmed.ncbi.nlm.nih.gov/${q.pmid}/`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-[12px] font-mono text-[#c4b5fd] hover:text-nt-text transition-colors inline-flex items-center gap-1"
                          >
                            PMID:{q.pmid} <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                        <span className="text-[12px] font-mono text-nt-text-muted ml-auto">
                          {expandedSet.has(i) ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </span>
                      </div>
                    </div>
                  </button>

                  {/* Expanded Details */}
                  {expandedSet.has(i) && (
                    <div className="border-t border-nt-border px-4 py-3 space-y-3 animate-fade-in bg-nt-bg/50">
                      {q.methods && (
                        <div>
                          <h5 className="text-[12px] font-mono font-bold tracking-widest text-nt-text-muted mb-1">
                            Suggested Methods
                          </h5>
                          <p className="text-[14px] text-nt-text-sec leading-relaxed">{q.methods}</p>
                        </div>
                      )}
                      {q.citation_context && (
                        <div>
                          <h5 className="text-[12px] font-mono font-bold tracking-widest text-nt-text-muted mb-1">
                            Scientific Context
                          </h5>
                          <p className="text-[14px] text-nt-text-sec/80 leading-relaxed italic">
                            {q.citation_context}
                          </p>
                        </div>
                      )}
                      {q.pmid && citationMap.has(q.pmid) && (
                        <div>
                          <h5 className="text-[12px] font-mono font-bold tracking-widest text-nt-text-muted mb-1">
                            Source Paper
                          </h5>
                          <p className="text-[13px] text-[#c4b5fd]">
                            {citationMap.get(q.pmid)?.title || `PMID ${q.pmid}`}
                            <span className="text-nt-text-muted"> — {citationMap.get(q.pmid)?.authors} ({citationMap.get(q.pmid)?.year})</span>
                          </p>
                        </div>
                      )}
                      <button
                        onClick={() => handleCreateProject(q, i)}
                        disabled={creatingProject === i}
                        className="w-full py-2 bg-nt-primary hover:bg-nt-secondary disabled:opacity-30 text-black text-[13px] font-mono font-bold tracking-widest transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {creatingProject === i ? (
                          <>
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            Creating Project...
                          </>
                        ) : (
                          <>
                            <FolderGit className="w-3 h-3" />
                            Start Research Project From This Question
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {/* Overall Score Summary */}
              <div className="bg-nt-surface border border-nt-border p-4 flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-4 text-[13px] font-mono flex-wrap">
                  <span className="text-nt-text-muted tracking-widest">Average Scores:</span>
                  <span className="text-emerald-400 font-bold">
                    Feasibility: {(questions.reduce((a, q) => a + q.feasibility, 0) / questions.length).toFixed(1)}
                  </span>
                  <span className="text-[#a3e635] font-bold">
                    Novelty: {(questions.reduce((a, q) => a + q.novelty, 0) / questions.length).toFixed(1)}
                  </span>
                  <span className="text-[#c4b5fd] font-bold">
                    Impact: {(questions.reduce((a, q) => a + q.impact, 0) / questions.length).toFixed(1)}
                  </span>
                </div>
                <button
                  onClick={handleGenerate}
                  disabled={loading || !topic.trim()}
                  className="px-3 py-1.5 bg-[#a3e635]/10 border border-[#a3e635]/40 text-[#a3e635] hover:bg-[#a3e635]/20 text-[12px] font-mono font-bold tracking-widest transition-all flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                  Regenerate
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-nt-surface/30 border-2 border-dashed border-nt-border h-full min-h-[500px] flex flex-col items-center justify-center p-8 text-center">
              <Crosshair className="w-12 h-12 text-[#a3e635]/40 mb-3" />
              <h4 className="text-sm font-mono tracking-widest text-nt-text">Generator Standing By</h4>
              <p className="text-nt-text-muted text-[13px] max-w-sm mt-1 leading-relaxed">
                Enter a research topic on the left and generate ten scored, evidence-backed questions to kickstart your next project.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
