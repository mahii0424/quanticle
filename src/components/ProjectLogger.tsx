import React, { useState, useMemo, useEffect } from "react";
import { FolderGit, CheckSquare, Search, Tag, Plus, Calendar, AlertTriangle, BookOpen, Trash, Brain, Lightbulb, ChevronDown, ChevronUp, Sparkles, ArrowRight, Target } from "lucide-react";
import { Profile, Project, ExperimentLog } from "../types";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";

interface ProjectLoggerProps {
  profile: Profile;
  projects: Project[];
  logs: ExperimentLog[];
  onProjectsUpdate: (updated: Project[]) => void;
  onLogsUpdate: (updated: ExperimentLog[]) => void;
  onPaywallTrigger: () => void;
}

export default function ProjectLogger({ profile, projects, logs, onProjectsUpdate, onLogsUpdate, onPaywallTrigger }: ProjectLoggerProps) {
  const { accessToken } = useAuth();
  const [activeProjectId, setActiveProjectId] = useState<string>("proj-1");

  // Project Creation Inputs
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [projectError, setProjectError] = useState<string | null>(null);
  const [logError, setLogError] = useState<string | null>(null);

  // Log creation Inputs
  const [hypothesis, setHypothesis] = useState("");
  const [methodology, setMethodology] = useState("");
  const [result, setResult] = useState("");
  const [conclusion, setConclusion] = useState("");
  const [logDate, setLogDate] = useState(new Date().toISOString().split("T")[0]);
  const [rawTags, setRawTags] = useState("");

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  
  // Auto-save draft state & hooks
  const [lastAutoSaved, setLastAutoSaved] = useState<string | null>(null);

  // Load draft when activeProjectId changes
  useEffect(() => {
    if (!activeProjectId) return;
    const saved = localStorage.getItem(`draft_log_${activeProjectId}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setHypothesis(parsed.hypothesis || "");
        setMethodology(parsed.methodology || "");
        setResult(parsed.result || "");
        setConclusion(parsed.conclusion || "");
        if (parsed.logDate) setLogDate(parsed.logDate);
        setRawTags(parsed.rawTags || "");
        // Set last saved indicator from localStorage meta if needed
        setLastAutoSaved(parsed.savedAt || "restored draft");
      } catch (e) {
        console.error("Failed to parse draft", e);
      }
    } else {
      // Clear fields if no draft exists
      setHypothesis("");
      setMethodology("");
      setResult("");
      setConclusion("");
      setRawTags("");
      setLastAutoSaved(null);
    }
  }, [activeProjectId]);

  // Periodic autosave every 30 seconds
  useEffect(() => {
    if (!activeProjectId) return;

    const interval = setInterval(() => {
      if (hypothesis.trim() || methodology.trim() || result.trim() || conclusion.trim() || rawTags.trim()) {
        const savedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const draft = {
          hypothesis,
          methodology,
          result,
          conclusion,
          logDate,
          rawTags,
          savedAt
        };
        localStorage.setItem(`draft_log_${activeProjectId}`, JSON.stringify(draft));
        setLastAutoSaved(savedAt);
      }
    }, 30000); // 30 seconds

    return () => clearInterval(interval);
  }, [activeProjectId, hypothesis, methodology, result, conclusion, logDate, rawTags]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    setProjectError(null);

    // Private tier limit check: Max 1 active project allowed
    if (profile.tier === "private" && projects.length >= 1) {
      setProjectError("Private Free Tier allows a maximum of 1 concurrent active research project log. Upgrade to Personal to register unlimited workspace configurations.");
      onPaywallTrigger();
      return;
    }

    try {
      const result = await fetchWithErrorHandling<Project>("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle, description: newDesc })
      }, accessToken);

      if (!result.success) {
        throw new Error(result.userMessage);
      }

      const freshProj = result.data;
      const updated = [freshProj, ...projects];
      onProjectsUpdate(updated);
      setActiveProjectId(freshProj.id);
      
      setNewTitle("");
      setNewDesc("");
      setProjectError(null);
    } catch (err: any) {
      setProjectError(`Failed to initialize workspace trace: ${err.message || "Network Error"}`);
    }
  };

  const handleCreateLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hypothesis.trim() || !activeProjectId) return;

    const tagsArray = rawTags.split(",").map(t => t.trim()).filter(Boolean);

    try {
      const logResult = await fetchWithErrorHandling<ExperimentLog>(`/api/projects/${activeProjectId}/logs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hypothesis,
          methodology,
          result,
          conclusion,
          date: logDate,
          tags: tagsArray
        })
      }, accessToken);

      if (!logResult.success) {
        throw new Error(logResult.userMessage);
      }

      const data = logResult.data;
      onLogsUpdate([data, ...logs]);

      // Clear
      setHypothesis("");
      setMethodology("");
      setResult("");
      setConclusion("");
      setRawTags("");
      localStorage.removeItem(`draft_log_${activeProjectId}`);
      setLastAutoSaved(null);
      setLogError(null);
    } catch (err: any) {
      setLogError(`Failed to append log entry: ${err.message || "Network Error"}`);
    }
  };

  // Filter logs based on search query or active project selection
  const projectLogs = useMemo(() => {
    return logs.filter(log => log.project_id === activeProjectId);
  }, [logs, activeProjectId]);

  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      // must be within current active project
      if (log.project_id !== activeProjectId) return false;

      if (!searchQuery.trim()) return true;

      const normQuery = searchQuery.toLowerCase();
      return (
        log.hypothesis.toLowerCase().includes(normQuery) ||
        log.methodology.toLowerCase().includes(normQuery) ||
        log.result.toLowerCase().includes(normQuery) ||
        log.conclusion.toLowerCase().includes(normQuery) ||
        log.tags.some(t => t.toLowerCase().includes(normQuery))
      );
    });
  }, [logs, activeProjectId, searchQuery]);

  const activeProjectObject = useMemo(() => {
    return projects.find(p => p.id === activeProjectId);
  }, [projects, activeProjectId]);

  // --- Feature 2: AI Entry Review ---
  const [reviewStates, setReviewStates] = useState<Record<string, { loading: boolean; feedback: any | null; error: string | null }>>({});

  const handleReviewEntry = async (logId: string, entryText: string, entryDate: string) => {
    if (entryText.trim().length < 20) return;

    setReviewStates(prev => ({ ...prev, [logId]: { loading: true, feedback: null, error: null } }));

    try {
      const result = await fetchWithErrorHandling<{ what_recorded_well: string; what_missing: string; one_improvement: string }>("/api/ai/lab/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryText, entryDate })
      }, accessToken);

      if (result.success) {
        setReviewStates(prev => ({ ...prev, [logId]: { loading: false, feedback: result.data, error: null } }));
      } else {
        setReviewStates(prev => ({ ...prev, [logId]: { loading: false, feedback: null, error: result.userMessage } }));
      }
    } catch (err: any) {
      setReviewStates(prev => ({ ...prev, [logId]: { loading: false, feedback: null, error: err.message || "Could not review entry." } }));
    }
  };

  // --- Feature 3: Next Entry Suggestion ---
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [suggestionLoading, setSuggestionLoading] = useState(false);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);
  const [suggestionEntryOpen, setSuggestionEntryOpen] = useState(false);
  // Feature: Hypothesis Tracker
  const [hypothesisResult, setHypothesisResult] = useState<any>(null);
  const [hypothesisLoading, setHypothesisLoading] = useState(false);

  const handleHypothesisCheck = async () => {
    if (!activeProjectId) return;
    setHypothesisLoading(true);
    setHypothesisResult(null);
    try {
      const result = await fetchWithErrorHandling<any>('/api/projects/' + activeProjectId + '/hypothesis-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }, accessToken);
      if (result.success) {
        setHypothesisResult(result.data.analysis);
      }
    } catch {}
    setHypothesisLoading(false);
  };

  // Reset hypothesis result when project changes
  useEffect(() => {
    setHypothesisResult(null);
  }, [activeProjectId]);

  const handleSuggestNext = async () => {
    if (!activeProjectId) return;

    setSuggestionLoading(true);
    setSuggestionError(null);
    setSuggestion(null);

    const recentEntries = logs
      .filter(l => l.project_id === activeProjectId)
      .slice(0, 3)
      .map(l => ({ date: l.date, text: `${l.hypothesis}: ${l.result}` }));

    try {
      const result = await fetchWithErrorHandling<{ suggestion: string }>("/api/ai/lab/suggest-next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recentEntries })
      }, accessToken);

      if (result.success) {
        setSuggestion(result.data.suggestion);
      } else {
        setSuggestionError(result.userMessage);
      }
    } catch (err: any) {
      setSuggestionError(err.message || "Could not generate suggestion.");
    } finally {
      setSuggestionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Title */}
      <div className="p-6 bg-slate-900/50 border border-slate-800 rounded-xl">
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <FolderGit className="w-5 h-5 text-teal-400" />
          Structured Project Logs
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          Maintain clean, audit-ready experimental journals complete with hypotheses, methodology, results, and full-text indexing.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in text-left">
        
        {/* Project workspace select / create column */}
        <div className="lg:col-span-4 space-y-4">
          
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-xs text-slate-400 uppercase tracking-wider pb-2 border-b border-slate-800/80">
              Select Active Investigation
            </h3>

            <div className="space-y-1">
              {projects.map(p => (
                <button
                  key={p.id}
                  onClick={() => setActiveProjectId(p.id)}
                  className={`w-full text-left px-3.5 py-3 rounded-lg border text-xs transition-all cursor-pointer flex items-start gap-2.5 ${
                    activeProjectId === p.id
                      ? "bg-teal-500/10 border-teal-500 text-teal-400 font-semibold"
                      : "bg-slate-950/20 border-slate-800/60 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <CheckSquare className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <div>
                    <h4 className="font-medium tracking-tight h-[1.25rem] line-clamp-1">{p.title}</h4>
                    <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{p.description}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Create new Investigation log */}
          <form onSubmit={handleCreateProject} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-xs text-slate-400 uppercase tracking-wider pb-1 border-b border-slate-800/80">
              Create New Project Trace
            </h3>

            {projectError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-450 text-[10px] rounded-lg leading-relaxed flex gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 text-rose-400 mt-0.5" />
                <span>{projectError}</span>
              </div>
            )}

            <div>
              <label className="text-[10px] text-slate-500 uppercase font-bold">Investigation Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Synthesis of Silver Colloids"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200"
              />
            </div>

            <div>
              <label className="text-[10px] text-slate-500 uppercase font-bold text-left">Primary Hypothesis scope</label>
              <textarea
                rows={2}
                value={newDesc}
                placeholder="A brief overview describing what objectives and methods are under observation..."
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-250"
              />
            </div>

            <button
              id="logger-project-create"
              type="submit"
              className="w-full py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded text-xs cursor-pointer transition-colors"
            >
              Initialize Workspace Trace
            </button>
          </form>

        </div>

        {/* Selected Project logs column */}
        <div className="lg:col-span-8 space-y-4">
          
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            
            {/* Expanded Scope Header */}
            {activeProjectObject ? (
              <div className="border-b border-slate-800 pb-3">
                <span className="text-[9px] font-bold text-teal-400 uppercase tracking-widest block font-mono">Workspace Detail</span>
                <h3 className="text-base font-semibold text-slate-200 mt-0.5">{activeProjectObject.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed mt-1">{activeProjectObject.description}</p>
              </div>
            ) : (
              <div className="text-slate-500 text-xs">Choose or create an active project logging directory first.</div>
            )}

            {/* FULL-TEXT SEARCH BLOCK */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
              <input
                id="logger-log-search"
                type="text"
                placeholder="Full-test index query search across hypotheses or findings..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3.5 py-2 text-xs text-slate-200 placeholder-slate-600 focus:outline-none"
              />
            </div>

            {/* LOGS TABLE VIEW */}
            <div className="space-y-4.5 overflow-y-auto pr-1">
              {filteredLogs.map(log => {
                const reviewState = reviewStates[log.id];
                const entryText = `Hypothesis: ${log.hypothesis}\nMethodology: ${log.methodology}\nResult: ${log.result}\nConclusion: ${log.conclusion || "N/A"}`;

                return (
                  <div key={log.id} className="bg-slate-950/60 border border-slate-850 p-4 rounded-xl space-y-3 hover:border-teal-400/10 transition-colors">
                    <div className="flex justify-between items-center bg-slate-900/60 py-1.5 px-3 rounded-lg border-b border-slate-850">
                      <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5 font-mono">
                        <Calendar className="w-3.5 h-3.5 text-teal-400" />
                        {log.date}
                      </span>
                      <div className="flex flex-wrap gap-1.5 items-center">
                        {log.tags.map((tag, i) => (
                          <span key={i} className="px-2 py-0.5 text-[9px] bg-teal-500/10 text-teal-400 border border-teal-500/20 font-bold rounded-md flex items-center gap-0.5">
                            <Tag className="w-2.5 h-2.5" />
                            {tag}
                          </span>
                        ))}
                        {/* Feature 2: AI Review Button */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const minText = [log.hypothesis, log.methodology, log.result, log.conclusion].filter(Boolean).join(' ').trim();
                            if (minText.length < 20) return;
                            handleReviewEntry(log.id, entryText, log.date);
                          }}
                          disabled={reviewState?.loading}
                          title={entryText.trim().length < 20 ? "Write at least a sentence before requesting a review." : "AI Review"}
                          className={`px-2 py-0.5 text-[9px] font-bold rounded-md flex items-center gap-1 cursor-pointer transition-colors ${
                            reviewState?.loading
                              ? "bg-slate-800 text-slate-500"
                              : entryText.trim().length < 20
                                ? "bg-slate-800/40 text-slate-600 cursor-not-allowed"
                                : "bg-purple-500/10 text-purple-400 border border-purple-500/20 hover:bg-purple-500/20"
                          }`}
                        >
                          <Brain className="w-2.5 h-2.5" />
                          {reviewState?.loading ? "Reviewing..." : "AI Review"}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs leading-relaxed text-slate-350">
                      <div>
                        <strong className="text-[10px] text-teal-400 uppercase font-mono tracking-widest block">Hypothesis</strong>
                        <p className="font-sans pl-2.5 border-l border-teal-500/30">{log.hypothesis}</p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1 border-t border-slate-900/40">
                        <div>
                          <strong className="text-[10px] text-purple-400 uppercase font-mono tracking-widest block">Methodology</strong>
                          <p className="font-sans text-slate-400 pl-2.5">{log.methodology}</p>
                        </div>

                        <div>
                          <strong className="text-[10px] text-emerald-400 uppercase font-mono tracking-widest block">Logged Findings</strong>
                          <p className="font-sans text-slate-400 pl-2.5">{log.result}</p>
                        </div>
                      </div>

                      {log.conclusion && (
                        <div className="pt-2 border-t border-slate-900/40">
                          <strong className="text-[10px] text-purple-400 uppercase font-mono tracking-widest block">Conclusion Summary</strong>
                          <p className="font-sans text-slate-320 pl-2.5">{log.conclusion}</p>
                        </div>
                      )}
                    </div>

                    {/* Feature 2: AI Review Feedback Panel */}
                    {reviewState && (reviewState.feedback || reviewState.error) && (
                      <div className="pt-2 border-t border-slate-800/60 space-y-2.5 animate-fade-in">
                        {reviewState.error ? (
                          <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-[10px] text-rose-300">
                            {reviewState.error}
                          </div>
                        ) : reviewState.feedback ? (
                          <div className="space-y-2">
                            {/* What's recorded well — green */}
                            <div className="p-2.5 bg-emerald-500/5 border-l-2 border-emerald-500 rounded">
                              <span className="text-[9px] font-bold text-emerald-400 uppercase tracking-wider font-mono">✓ What's recorded well</span>
                              <p className="text-[10px] text-slate-300 mt-0.5 leading-relaxed">{reviewState.feedback.what_recorded_well}</p>
                            </div>
                            {/* What's missing — amber */}
                            <div className="p-2.5 bg-amber-500/5 border-l-2 border-amber-500 rounded">
                              <span className="text-[9px] font-bold text-amber-400 uppercase tracking-wider font-mono">⚡ What's missing</span>
                              <p className="text-[10px] text-slate-300 mt-0.5 leading-relaxed">{reviewState.feedback.what_missing}</p>
                            </div>
                            {/* Improvement suggestion — teal */}
                            <div className="p-2.5 bg-teal-500/5 border-l-2 border-teal-500 rounded">
                              <span className="text-[9px] font-bold text-teal-400 uppercase tracking-wider font-mono">✦ One improvement</span>
                              <p className="text-[10px] text-slate-300 mt-0.5 leading-relaxed">{reviewState.feedback.one_improvement}</p>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}

                    {/* Show inline warning for short entries */}
                    {!reviewState && entryText.trim().length < 20 && (
                      <div className="text-[9px] text-slate-500 font-mono italic pt-1">Write at least a sentence before requesting a review.</div>
                    )}
                  </div>
                );
              })}

              {filteredLogs.length === 0 && (
                <div className="text-center py-8 text-slate-650 bg-slate-950/20 rounded-xl border border-dashed border-slate-900 text-xs font-semibold">
                  No registered test logs or active index hits found for this workspace selection.
                </div>
              )}
            </div>


{/* Hypothesis Tracker — only show when project has ≥3 logs */}
{activeProjectObject && projectLogs.length >= 3 && (
  <div className="mt-4 p-4 bg-[#0a0e27] border border-[#2a3050] rounded-lg">
    <div className="flex items-center justify-between mb-3">
      <div className="flex items-center gap-2">
        <Target className="w-4 h-4 text-[#00C2A8]" />
        <span className="text-xs font-bold text-white uppercase tracking-wider">Hypothesis Status</span>
      </div>
      <button
        onClick={handleHypothesisCheck}
        disabled={hypothesisLoading}
        className="text-[11px] bg-[#1a1f3a] border border-[#2a3050] hover:border-[#00C2A8] text-gray-300 px-3 py-1 rounded transition-colors disabled:opacity-50"
      >
        {hypothesisLoading ? 'Analyzing...' : 'Analyze'}
      </button>
    </div>
    {hypothesisResult && (
      <div className="space-y-3">
        <div className={'flex items-center gap-2 p-3 rounded-lg border ' + (hypothesisResult.verdict === 'supporting' ? 'bg-emerald-900/20 border-emerald-700/30' : hypothesisResult.verdict === 'contradicting' ? 'bg-red-900/20 border-red-700/30' : 'bg-amber-900/20 border-amber-700/30')}>
          <span className="text-xl">{hypothesisResult.verdict === 'supporting' ? '✅' : hypothesisResult.verdict === 'contradicting' ? '❌' : '⚠️'}</span>
          <div>
            <p className={'text-xs font-bold uppercase ' + (hypothesisResult.verdict === 'supporting' ? 'text-emerald-400' : hypothesisResult.verdict === 'contradicting' ? 'text-red-400' : 'text-amber-400')}>
              {String(hypothesisResult.verdict).replace(/_/g, ' ')} · {hypothesisResult.confidence || 0}% confidence
            </p>
            <p className="text-xs text-gray-300 mt-0.5">{hypothesisResult.summary}</p>
          </div>
        </div>
        {hypothesisResult.gaps?.length > 0 && (
          <div>
            <p className="text-[10px] text-gray-500 font-mono uppercase mb-1">What missing</p>
            {hypothesisResult.gaps.map((gap: string, i: number) => (
              <p key={i} className="text-xs text-amber-300 flex items-start gap-1.5 mb-1">
                <span className="text-amber-500 mt-0.5">→</span> {gap}
              </p>
            ))}
          </div>
        )}
        {hypothesisResult.recommended_next_experiment && (
          <div className="bg-[#1a1f3a] border border-[#00C2A8]/20 rounded p-2.5">
            <p className="text-[10px] text-[#00C2A8] font-mono uppercase mb-1">Recommended next experiment</p>
            <p className="text-xs text-gray-200">{hypothesisResult.recommended_next_experiment}</p>
          </div>
        )}
      </div>
    )}
    {!hypothesisResult && !hypothesisLoading && (
      <p className="text-xs text-gray-500">Click Analyze to check if your {projectLogs.length} log entries support your hypothesis.</p>
    )}
  </div>
)}

            {/* Feature 3: Next Entry Suggestion */}
            <div className="border-t border-slate-800/60 pt-4 space-y-3">
              <button
                onClick={handleSuggestNext}
                disabled={suggestionLoading || logs.filter(l => l.project_id === activeProjectId).length === 0}
                className={`px-3 py-1.5 border text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                  suggestionLoading
                    ? "bg-slate-800 border-slate-700 text-slate-500"
                    : "bg-transparent border-slate-700 hover:border-teal-500/40 text-slate-400 hover:text-teal-400"
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" />
                {suggestionLoading ? "Thinking..." : "What should I write next?"}
              </button>

              {suggestionError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-[10px] text-rose-300">
                  {suggestionError}
                </div>
              )}

              {suggestion && !suggestionError && (
                <div className="p-4 bg-teal-500/5 border border-teal-500/20 rounded-xl space-y-3 animate-fade-in">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                    <span className="text-[9px] font-bold text-teal-400 uppercase tracking-wider font-mono">Suggested next entry</span>
                  </div>
                  <p className="text-[10.5px] text-slate-300 leading-relaxed font-sans">{suggestion}</p>
                  <button
                    onClick={() => {
                      setSuggestionEntryOpen(true);
                      // Scroll to the new entry form
                      const form = document.getElementById("logger-log-add");
                      if (form) form.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="px-3 py-1.5 bg-teal-500/10 border border-teal-500/30 text-teal-400 hover:bg-teal-500/20 text-[10px] font-bold rounded flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    Start new entry <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}

              {!suggestion && !suggestionLoading && !suggestionError && logs.filter(l => l.project_id === activeProjectId).length === 0 && activeProjectObject && (
                <p className="text-[10px] text-slate-500 font-mono italic">Write your first entry before asking for a suggestion.</p>
              )}
            </div>

            {/* ADD EXPERIMENT LOG FORM */}
            <form onSubmit={handleCreateLog} className="pt-5 border-t border-slate-800 bg-slate-950/40 p-4 rounded-xl space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Append Log Entry</span>
                {lastAutoSaved && (
                  <span className="text-[9px] font-mono text-teal-400 font-medium tracking-wide bg-teal-500/10 px-2 py-0.5 border border-teal-500/20 rounded-md animate-pulse">
                    Draft Autosaved: {lastAutoSaved}
                  </span>
                )}
              </div>

              {logError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-450 text-[10px] rounded-lg leading-relaxed flex gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 text-rose-400 mt-0.5" />
                  <span>{logError}</span>
                </div>
              )}
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="col-span-2 grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-500 uppercase font-bold">Log Date</label>
                    <input type="date" value={logDate} onChange={(e) => setLogDate(e.target.value)} className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-200 font-mono" />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 uppercase font-bold">Tags (comma split)</label>
                    <input type="text" placeholder="e.g. PCR, GAPDH" value={rawTags} onChange={(e) => setRawTags(e.target.value)} className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-200" />
                  </div>
                </div>

                <div className="col-span-2">
                  <label className="text-[10px] text-slate-500 uppercase font-bold">Hypothesis under test</label>
                  <input type="text" required placeholder="Describe what variables are under observation..." value={hypothesis} onChange={(e) => setHypothesis(e.target.value)} className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-teal-500" />
                </div>

                <div>
                  <label className="text-[10px] text-slate-500 uppercase font-bold">Methodology Steps</label>
                  <textarea rows={2} placeholder="Volume, temperature, reagent volumes..." value={methodology} onChange={(e) => setMethodology(e.target.value)} className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200" />
                </div>

                <div>
                  <label className="text-[10px] text-slate-500 uppercase font-bold">Experimental Results</label>
                  <textarea rows={2} placeholder="Observations, peaks, slopes recorded..." value={result} onChange={(e) => setResult(e.target.value)} className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200" />
                </div>

                <div className="col-span-2">
                  <label className="text-[10px] text-slate-500 uppercase font-bold">Concluding takeaway</label>
                  <input type="text" placeholder="Do findings resolve positive or falsify hypothesis?" value={conclusion} onChange={(e) => setConclusion(e.target.value)} className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-200" />
                </div>
              </div>

              <button
                id="logger-log-add"
                type="submit"
                className="w-full py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded text-xs cursor-pointer flex items-center justify-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Commit Log Entry to Index
              </button>
            </form>

          </div>

        </div>

      </div>

    </div>
  );
}
