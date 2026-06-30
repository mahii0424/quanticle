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

  const getScoreColor = (score: number): string => {
    if (score >= 4) return "text-emerald-400";
    if (score >= 3) return "text-amber-400";
    return "text-slate-400";
  };

  const getScoreBg = (score: number): string => {
    if (score >= 4) return "bg-emerald-500/10 border-emerald-500/30";
    if (score >= 3) return "bg-amber-500/10 border-amber-500/30";
    return "bg-slate-800/50 border-slate-700/30";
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
      {/* Header */}
      <div className="p-6 bg-[#071420] border-2 border-[#1A3347] rounded-xl">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Lightbulb className="w-5 h-5 text-amber-400" />
          AI Research Question Generator
        </h2>
        <p className="text-slate-400 text-xs mt-1 leading-relaxed">
          Generate 10 novel, scored research questions with cited evidence from PubMed — covering feasibility, novelty, and impact. Turn your best question into a full research project with one click.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Input Panel */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4 h-fit">
            <div className="pb-3 border-b border-[#1A3347]">
              <h3 className="font-semibold text-slate-200 text-xs uppercase font-mono tracking-wider flex items-center gap-1.5">
                <Target className="w-4 h-4 text-amber-400" />
                Research Parameters
              </h3>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-mono font-bold text-slate-400 uppercase mb-1.5">
                  1. Research Topic or Area <span className="text-rose-400">*</span>
                </label>
                <textarea
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. The effect of microplastics on marine bacterial communities"
                  rows={3}
                  className="w-full bg-[#020B12] border border-[#1A3347] p-2.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-amber-500/50 text-xs font-sans leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono font-bold text-slate-400 uppercase mb-1.5">
                  2. Research Goal (Optional)
                </label>
                <textarea
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="e.g. I want to design a science fair project that tests how plastic particles affect ocean bacteria growth"
                  rows={2}
                  className="w-full bg-[#020B12] border border-[#1A3347] p-2.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-amber-500/50 text-xs font-sans leading-relaxed"
                />
              </div>

              <button
                onClick={handleGenerate}
                disabled={loading || !topic.trim()}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer shadow"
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
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Project Created Success */}
          {projectCreated && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2 animate-fade-in">
              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Project created: "{projectCreated}..."</span>
            </div>
          )}

          {/* Follow-up questions */}
          {followUps.length > 0 && (
            <div className="bg-[#071420] border border-[#1A3347] p-4 space-y-2">
              <h4 className="text-[9px] font-mono font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <TrendingUp className="w-3 h-3" />
                Follow-Up Questions
              </h4>
              <ul className="space-y-1.5">
                {followUps.map((q, i) => (
                  <li key={i} className="text-[11px] text-slate-400 font-sans pl-3 border-l-2 border-amber-500/30 leading-relaxed">
                    {q}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Citations */}
          {citations.length > 0 && (
            <div className="bg-[#071420] border border-[#1A3347] p-4 space-y-2">
              <h4 className="text-[9px] font-mono font-bold uppercase tracking-wider text-teal-400 flex items-center gap-1.5">
                <BookOpen className="w-3 h-3" />
                Cited Sources ({citations.length})
              </h4>
              <ul className="space-y-1 max-h-40 overflow-y-auto">
                {citations.map((c: any, i: number) => (
                  <li key={i} className="text-[10px] text-slate-500 font-sans leading-relaxed">
                    <a
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-teal-400 transition-colors inline-flex items-center gap-1"
                    >
                      {c.title || `PMID ${c.pmid}`}
                      <ExternalLink className="w-2.5 h-2.5 inline" />
                    </a>
                    <span className="block text-[9px] text-slate-600">{c.authors} ({c.year})</span>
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
              <div className="flex items-center justify-between bg-[#071420] border border-[#1A3347] px-4 py-2">
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                  <span className="text-amber-400">{questions.length}</span> Questions Generated
                </span>
                <button
                  onClick={toggleExpandAll}
                  className="text-[9px] font-mono font-bold uppercase text-slate-500 hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Layers className="w-3 h-3" />
                  {allExpanded ? "Collapse All" : "Expand All"}
                </button>
              </div>

              {/* Questions List */}
              {questions.map((q, i) => (
                <div
                  key={i}
                  className="bg-[#071420] border border-[#1A3347] hover:border-amber-500/30 transition-all overflow-hidden"
                >
                  {/* Question Header */}
                  <button
                    onClick={() => toggleExpand(i)}
                    className="w-full flex items-start gap-3 p-4 text-left cursor-pointer hover:bg-[#0C1F30]/50 transition-colors"
                  >
                    <span className="w-6 h-6 bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center text-[10px] font-bold font-mono shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white leading-snug">
                        {q.question}
                      </p>
                      {/* Score badges */}
                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 border ${getScoreBg(q.feasibility)} ${getScoreColor(q.feasibility)}`}>
                          ⚡ {q.feasibility}/5 Feasibility
                        </span>
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 border ${getScoreBg(q.novelty)} ${getScoreColor(q.novelty)}`}>
                          ✦ {q.novelty}/5 Novelty
                        </span>
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 border ${getScoreBg(q.impact)} ${getScoreColor(q.impact)}`}>
                          ● {q.impact}/5 Impact
                        </span>
                        {q.pmid && (
                          <a
                            href={`https://pubmed.ncbi.nlm.nih.gov/${q.pmid}/`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-[9px] font-mono text-teal-500 hover:text-teal-300 transition-colors inline-flex items-center gap-1"
                          >
                            PMID:{q.pmid} <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                        <span className="text-[9px] font-mono text-slate-600 ml-auto">
                          {expandedSet.has(i) ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </span>
                      </div>
                    </div>
                  </button>

                  {/* Expanded Details */}
                  {expandedSet.has(i) && (
                    <div className="border-t border-[#1A3347] px-4 py-3 space-y-3 animate-fade-in bg-[#020B12]/50">
                      {q.methods && (
                        <div>
                          <h5 className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Suggested Methods
                          </h5>
                          <p className="text-[11px] text-slate-300 leading-relaxed">{q.methods}</p>
                        </div>
                      )}
                      {q.citation_context && (
                        <div>
                          <h5 className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Scientific Context
                          </h5>
                          <p className="text-[11px] text-slate-400 leading-relaxed italic">
                            {q.citation_context}
                          </p>
                        </div>
                      )}
                      {q.pmid && citationMap.has(q.pmid) && (
                        <div>
                          <h5 className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Source Paper
                          </h5>
                          <p className="text-[10px] text-teal-400">
                            {citationMap.get(q.pmid)?.title || `PMID ${q.pmid}`}
                            <span className="text-slate-500"> — {citationMap.get(q.pmid)?.authors} ({citationMap.get(q.pmid)?.year})</span>
                          </p>
                        </div>
                      )}
                      <button
                        onClick={() => handleCreateProject(q, i)}
                        disabled={creatingProject === i}
                        className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[10px] font-mono font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer"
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
              <div className="bg-[#071420] border border-[#1A3347] p-4 flex items-center justify-between">
                <div className="flex items-center gap-4 text-[10px] font-mono">
                  <span className="text-slate-500">Average Scores:</span>
                  <span className="text-emerald-400 font-bold">
                    Feasibility: {(questions.reduce((a, q) => a + q.feasibility, 0) / questions.length).toFixed(1)}
                  </span>
                  <span className="text-amber-400 font-bold">
                    Novelty: {(questions.reduce((a, q) => a + q.novelty, 0) / questions.length).toFixed(1)}
                  </span>
                  <span className="text-blue-400 font-bold">
                    Impact: {(questions.reduce((a, q) => a + q.impact, 0) / questions.length).toFixed(1)}
                  </span>
                </div>
                <button
                  onClick={handleGenerate}
                  disabled={loading || !topic.trim()}
                  className="px-3 py-1.5 bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 text-[9px] font-mono font-bold uppercase tracking-wider transition-all flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                  Regenerate
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-[#071420]/30 border-2 border-dashed border-[#1A3347] h-full min-h-[500px] flex flex-col items-center justify-center p-8 text-center">
              <Crosshair className="w-12 h-12 text-amber-500/40 mb-3" />
              <h4 className="text-xs font-mono uppercase tracking-wider text-white">Question Generator Ready</h4>
              <p className="text-slate-500 text-[10px] max-w-sm mt-1 leading-relaxed">
                Enter a research topic on the left and click "Generate Research Questions" to get 10 scored, evidence-backed questions to kickstart your next project.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
