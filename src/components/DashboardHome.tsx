import React, { useState, useEffect, useCallback, useMemo } from "react";
import { 
  Compass, BookOpen, Layers, Activity, TrendingUp, CheckCircle, ListPlus, 
  FolderGit, Database, RefreshCw, FileText, ChevronRight, HelpCircle, 
  Key, Calendar, PlayCircle, ClipboardCheck, Sparkles, Sun, 
  BrainCircuit, Clock, Cpu, Search, Lightbulb, Zap, Award, X,
  ChevronDown, ChevronUp, ArrowRight, Target
} from "lucide-react";
import StreamText from "./StreamText";
import CitationStrip from "./CitationStrip";
import TrustBadge from "./TrustBadge";
import { FollowUpChips } from "./AIResponseRenderer";
import ActivityHeatmap from "./ActivityHeatmap";
import CrossToolRecommendations from "./CrossToolRecommendations";
import { syncRoadmapStatus } from "../utils/roadmap";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import { apiFetch } from "../lib/apiFetch";

interface DashboardHomeProps {
  projects: any[];
  papers: any[];
  protocolsCount: number;
  onSelectTab: (tab: any) => void;
  onSelectStage?: (stageId: string) => void;
  recentLogs?: any[];
}

export default function DashboardHome({
  projects,
  papers,
  protocolsCount,
  onSelectTab,
  onSelectStage,
  recentLogs = []
}: DashboardHomeProps) {
  const { accessToken } = useAuth();
  const [briefing, setBriefing] = useState<string | null>(null);
  const [briefingFollowUps, setBriefingFollowUps] = useState<string[]>([]);
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [pubmedResults, setPubmedResults] = useState<any[]>([]);
  const [loadingPubmed, setLoadingPubmed] = useState(false);
  const [lessonHistory, setLessonHistory] = useState<any[]>([]);
  const [todaysBriefing, setTodaysBriefing] = useState<string | null>(null);
  const [cachedBriefing, setCachedBriefing] = useState<string | null>(null);
  const [loadingTodaysBriefing, setLoadingTodaysBriefing] = useState(false);
  const [todaysBriefingError, setTodaysBriefingError] = useState(false);
  const [activityByDate, setActivityByDate] = useState<Record<string, { count: number; xp: number }> | null>(null);
  const [dailyGoals, setDailyGoals] = useState<Array<{id: string; label: string; xp: number; icon: string; done: boolean}>>([]);
  const [allGoalsDone, setAllGoalsDone] = useState(false);
  const [ragStats, setRagStats] = useState<{papers_in_knowledge_base: number; rag_enabled: boolean} | null>(null);

  // Autopilot state (Task 5)
  const [autopilotOpen, setAutopilotOpen] = useState(false);
  const [autopilotLoading, setAutopilotLoading] = useState(false);
  const [autopilotStep, setAutopilotStep] = useState<string>("");
  const [autopilotResult, setAutopilotResult] = useState<any>(null);

  // Memory state (Task 6)
  const [memories, setMemories] = useState<any[]>([]);
  const [memoriesLoading, setMemoriesLoading] = useState(false);
  const [memorySearch, setMemorySearch] = useState("");
  const [memorySearchResults, setMemorySearchResults] = useState<any[] | null>(null);

  // Briefing schedule state (Task 8)
  const [briefingScheduled, setBriefingScheduled] = useState(false);
  const [briefingTime, setBriefingTime] = useState("08:00");

  // Briefing collapsible state
  const [briefingCollapsed, setBriefingCollapsed] = useState(() => {
    try { return localStorage.getItem('quanticle_daily_briefing_collapsed') === 'true'; } catch { return false; }
  });

  const toggleBriefingCollapsed = () => {
    const next = !briefingCollapsed;
    setBriefingCollapsed(next);
    localStorage.setItem('quanticle_daily_briefing_collapsed', String(next));
  };

  // Load cached briefing from localStorage & lesson history from API
  useEffect(() => {
    const cached = localStorage.getItem("quanticle_last_briefing");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        setCachedBriefing(parsed.text);
      } catch {}
    }
    // Load briefing schedule preference
    const saved = localStorage.getItem("quanticle_briefing_schedule");
    if (saved) {
      try {
        const s = JSON.parse(saved);
        setBriefingScheduled(s.enabled);
        setBriefingTime(s.time || "08:00");
      } catch {}
    }
    // Load memories
    fetchMemories();
  }, []);

  useEffect(() => {
    const loadPreprints = async () => {
      setPreprintLoading(true);
      try {
        const resp = await fetch('/api/alerts/preprints/new?days=7', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const data = await resp.json();
        if (data.preprints) setPreprints(data.preprints);
      } catch { /* silent */ }
      setPreprintLoading(false);
    };
    loadPreprints();
  }, []);

  // Load lesson history from API
  useEffect(() => {
    if (!accessToken) return;
    apiFetch("/api/lessons", {}, accessToken)
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) {
          setLessonHistory(data);
        }
      })
      .catch(() => {
        // fallback: silently ignore
      });
  }, [accessToken]);

  // Roadmap Stages definition with plain English descriptions
  const stages = [
    {
      id: "define_question",
      title: "Define your research question",
      desc: "Write down a clear, specific question that you want to answer.",
      duration: "~15 minutes",
    },
    {
      id: "search_literature",
      title: "Search the literature",
      desc: "Search for real scientific papers using simple and smart search words.",
      duration: "~25 minutes",
    },
    {
      id: "screen_papers",
      title: "Screen and select papers",
      desc: "Read the summaries of different papers to decide which ones are useful.",
      duration: "~20 minutes",
    },
    {
      id: "assess_quality",
      title: "Assess study quality",
      desc: "Check if a study was done carefully or if there are potential flaws.",
      duration: "~15 minutes",
    },
    {
      id: "run_analysis",
      title: "Run your analysis",
      desc: "Group your findings together or run a simulator to see what happens.",
      duration: "~30 minutes",
    },
    {
      id: "generate_protocol",
      title: "Generate your protocol",
      desc: "Create step-by-step instructions for your lab experiments.",
      duration: "~20 minutes",
    },
    {
      id: "write_methods",
      title: "Write your methods section",
      desc: "Write a clear explanation of how you did your research.",
      duration: "~15 minutes",
    }
  ];

  // Load roadmap statuses from local storage
  const [roadmapStates, setRoadmapStates] = useState<Record<string, string>>({});

  useEffect(() => {
    const loadStates = () => {
      const states: Record<string, string> = {};
      stages.forEach((stage) => {
        states[stage.id] = localStorage.getItem(`quanticle_roadmap_${stage.id}`) || "Not started";
      });
      setRoadmapStates(states);
    };

    loadStates();

    const handleSync = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail) {
        const { stepId, status } = customEvent.detail;
        setRoadmapStates((prev) => ({ ...prev, [stepId]: status }));
      }
    };

    window.addEventListener("quanticle_roadmap_sync", handleSync);
    return () => {
      window.removeEventListener("quanticle_roadmap_sync", handleSync);
    };
  }, []);

  const handleStageClick = (stageId: string) => {
    // Save state update in localstorage to show transition to "In progress"
    if (roadmapStates[stageId] === "Not started") {
      syncRoadmapStatus(stageId, "In progress");
    }
    
    if (onSelectStage) {
      onSelectStage(stageId);
    } else {
      // Fallback tab map
      const tabMap: Record<string, string> = {
        define_question: "systematic",
        search_literature: "systematic",
        screen_papers: "systematic",
        assess_quality: "systematic",
        run_analysis: "meta",
        generate_protocol: "protocols",
        write_methods: "synthesis"
      };
      onSelectTab(tabMap[stageId] || "home");
    }
  };

  // Dynamically derive recent lab activities from real user data (Zero mock data!)
  const activities = React.useMemo(() => {
    const list: Array<{ id: string; text: string; time: string; type: string }> = [];

    projects.forEach((proj) => {
      list.push({
        id: `act-proj-${proj.id}`,
        text: `Created project: "${proj.title}"`,
        time: "Active project",
        type: "project"
      });
    });

    recentLogs.forEach((log) => {
      list.push({
        id: `act-log-${log.id}`,
        text: `Wrote experiment log for hypothesis: "${log.hypothesis}"`,
        time: log.date || "Recently",
        type: "log"
      });
    });

    papers.forEach((paper) => {
      list.push({
        id: `act-paper-${paper.id}`,
        text: `Saved paper: "${paper.title}"`,
        time: paper.year ? `Published ${paper.year}` : "Saved paper",
        type: "paper"
      });
    });

    if (list.length === 0) {
      list.push({
        id: "act-empty",
        text: "Started your new science journey! Setup your first project to see your activity feed update.",
        time: "Just now",
        type: "system"
      });
    }

    return list.slice(0, 5);
  }, [projects, recentLogs, papers]);

  const generateBriefing = async () => {
    setLoadingBriefing(true);
    setBriefing(null);

    const projectContextStr = projects.length > 0 
      ? `Active research project: "${projects[0].title}". Project focus: "${projects[0].description}"`
      : "No projects configured yet.";

    const logContextStr = recentLogs.length > 0
      ? `Recent log entry hypothesis: "${recentLogs[0].hypothesis}". Result: "${recentLogs[0].result}"`
      : "No recent laboratory logs.";

    const papersContextStr = papers.length > 0
      ? `Saved papers count: ${papers.length}. Sample: "${papers[0].title}"`
      : "No papers saved yet.";

    try {
      const prompt = `You are a personalized academic research advisor assisting a talented student researcher.
Analyze their current workspace details and provide a cohesive, supportive Daily Research Briefing.
Workspace context:
- ${projectContextStr}
- ${logContextStr}
- ${papersContextStr}

In your response, provide exactly:
1. **Analytic Reflection**: Reflect briefly on their recent enzyme, clinical, or model states.
2. **PubMed literature context**: Propose 2 specific, realistic PubMed search targets or MeSH categories that could help contextualize their results.
3. **Next logical research move**: Recommend a precise next step inside Quanticle to progress (e.g., expanding PICO formats, reviewing bias domains, or generating protocols).

Keep the tone formal, academically rigorous, and supportive. Format as professional markdown.`;

      const systemPrompt = "You are a world-class scientific research mentor. Provide highly customized, advanced daily briefings for international competition contenders.";

      const result = await fetchWithErrorHandling<{ briefing: string; follow_up_questions?: string[] }>("/api/ai/daily-briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projects,
          recentEntries: recentLogs,
          papers,
          tasks: []
        })
      }, accessToken);

      if (!result.success) throw new Error(result.userMessage);
      setBriefing(result.data.briefing);
      setBriefingFollowUps(result.data.follow_up_questions || []);

      // Also trigger a simple, real PubMed query based on project tags
      triggerPubMedSearch();
    } catch (err: any) {
      setBriefing(`⚠️ **Briefing engine reset**: ${err.message || "Failed to parse contextual records. Please retry."}`);
    } finally {
      setLoadingBriefing(false);
    }
  };

  const triggerPubMedSearch = async () => {
    setLoadingPubmed(true);
    const query = projects[0]?.title ? projects[0].title.split(" ").slice(0, 3).join(" ") : "";
    setSearchQuery(query);

    try {
      const result = await fetchWithErrorHandling<any[]>(`/api/pubmed/search?term=${encodeURIComponent(query)}&max=3`, undefined, accessToken);
      if (result.success && result.data) {
        setPubmedResults(result.data);
      } else {
        setPubmedResults([]);
      }
    } catch (err) {
      console.warn("PubMed API search failed:", err);
      setPubmedResults([]);
    } finally {
      setLoadingPubmed(false);
    }
  };

  // Fetch fresh briefing in background on mount
  useEffect(() => {
    if (projects.length > 0 || papers.length > 0 || recentLogs.length > 0) {
      fetchTodaysBriefing(true);
    }
  }, []);

  // Load autopilot schedule check — auto-generate briefing if scheduled
  useEffect(() => {
    if (briefingScheduled && !loadingTodaysBriefing && !cachedBriefing && !todaysBriefing) {
      const now = new Date();
      const currentTime = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;
      if (currentTime === briefingTime) {
        fetchTodaysBriefing();
      }
    }
  }, [briefingScheduled, briefingTime]);

  const fetchMemories = async () => {
    if (!accessToken) return;
    setMemoriesLoading(true);
    try {
      const res = await fetchWithErrorHandling<any[]>("/api/memory?limit=5", undefined, accessToken);
      if (res.success && Array.isArray(res.data)) {
        setMemories(res.data);
      }
    } catch {}
    setMemoriesLoading(false);
  };

  const handleMemorySearch = async () => {
    if (!memorySearch.trim() || !accessToken) return;
    try {
      const res = await fetchWithErrorHandling<any[]>(`/api/memory/search?q=${encodeURIComponent(memorySearch)}`, undefined, accessToken);
      if (res.success) {
        setMemorySearchResults(res.data);
      }
    } catch {}
  };

  const handleRunAutopilot = async () => {
    if (!accessToken || projects.length === 0) return;
    setAutopilotLoading(true);
    setAutopilotResult(null);
    setAutopilotOpen(true);
    setAutopilotStep("Analyzing experiments...");
    try {
      // Simulate per-step loading with a slight initial delay
      await new Promise(r => setTimeout(r, 400));
      setAutopilotStep("Synthesizing patterns...");
      const res = await fetchWithErrorHandling<any>("/api/ai/autopilot/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_id: projects[0].id })
      }, accessToken);
      if (res.success) {
        setAutopilotResult(res.data);
      }
    } catch {}
    setAutopilotStep("");
    setAutopilotLoading(false);
  };

  const handleToggleBriefingSchedule = async (enabled: boolean) => {
    setBriefingScheduled(enabled);
    localStorage.setItem("quanticle_briefing_schedule", JSON.stringify({ enabled, time: briefingTime }));
    if (accessToken) {
      try {
        await fetchWithErrorHandling("/api/briefing/schedule", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled, time: briefingTime })
        }, accessToken);
      } catch {}
    }
  };

  const fetchTodaysBriefing = useCallback(async (isBackground = false) => {
    if (!isBackground) setLoadingTodaysBriefing(true);
    setTodaysBriefingError(false);
    setTodaysBriefing(null);

    try {
      const result = await fetchWithErrorHandling<{ briefing: string }>("/api/ai/daily-briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projects: projects.map(p => ({ title: p.title, status: p.status })),
          recentEntries: recentLogs.slice(0, 3).map(l => ({ date: l.date, text: `${l.hypothesis}: ${l.result}` })),
          papers: papers.map(p => ({ title: p.title, year: p.year })),
          tasks: []
        })
      }, accessToken);

      if (result.success) {
        setTodaysBriefing(result.data.briefing);
        setCachedBriefing(null);
        localStorage.setItem("quanticle_last_briefing", JSON.stringify({
          text: result.data.briefing,
          timestamp: Date.now()
        }));
      } else {
        setTodaysBriefingError(true);
      }
    } catch {
      setTodaysBriefingError(true);
    } finally {
      setLoadingTodaysBriefing(false);
    }
  }, [projects, papers, recentLogs]);

  // Achievements state
  const [achievements, setAchievements] = useState<any[]>([]);
  const [achievementsLoading, setAchievementsLoading] = useState(false);
  const [toastAchievements, setToastAchievements] = useState<string[]>([]);

  // Fetch daily goals
  useEffect(() => {
    if (!accessToken) return;
    Promise.all([
      apiFetch('/api/daily-goals/today', {}, accessToken).then(r => r.json()).catch(() => ({ goals: [], all_done: false })),
      apiFetch('/api/profile/activity-heatmap?weeks=12', {}, accessToken).then(r => r.json()).catch(() => ({ activityByDate: {} })),
      apiFetch('/api/rag/stats', {}, accessToken).then(r => r.json()).catch(() => null),
    ]).then(([goalsData, heatmapData, ragData]) => {
      setDailyGoals(goalsData.goals || []);
      setAllGoalsDone(goalsData.all_done || false);
      setActivityByDate(heatmapData.activityByDate || {});
      setRagStats(ragData);
    });
  }, [accessToken]);

  const [preprints, setPreprints] = useState<any[]>([]);
  const [preprintLoading, setPreprintLoading] = useState(false);
  const [preprintAlertTopic, setPreprintAlertTopic] = useState('');
  const [settingAlert, setSettingAlert] = useState(false);

  // Fetch achievements on mount
  useEffect(() => {
    if (!accessToken) return;
    setAchievementsLoading(true);
    fetchWithErrorHandling<any[]>("/api/achievements", undefined, accessToken).then(res => {
      if (res.success && Array.isArray(res.data)) {
        setAchievements(res.data);
      }
    }).catch(() => {}).finally(() => setAchievementsLoading(false));
  }, [accessToken]);

  // Fire-and-forget achievement check helper (called from parent after paper/protocol/lesson/log actions)
  const checkAchievements = useCallback(async (trigger: string) => {
    if (!accessToken) return;
    try {
      const res = await fetchWithErrorHandling<{ newly_unlocked: string[] }>("/api/achievements/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trigger })
      }, accessToken);
      if (res.success && res.data.newly_unlocked.length > 0) {
        setToastAchievements(prev => [...prev, ...res.data.newly_unlocked]);
        // Refresh achievements list
        const achRes = await fetchWithErrorHandling<any[]>("/api/achievements", undefined, accessToken);
        if (achRes.success && Array.isArray(achRes.data)) {
          setAchievements(achRes.data);
        }
        // Auto-dismiss toasts after 3 seconds
        setTimeout(() => {
          setToastAchievements(prev => prev.filter(a => !res.data.newly_unlocked.includes(a)));
        }, 3000);
      }
    } catch {}
  }, [accessToken]);

  // Load briefing schedule from profile on mount
  useEffect(() => {
    if (!accessToken) return;
    fetchWithErrorHandling<any>("/api/profile", undefined, accessToken).then(res => {
      if (res.success && res.data?.briefing_schedule) {
        const s = res.data.briefing_schedule;
        setBriefingScheduled(!!s.enabled);
        setBriefingTime(s.time || "08:00");
      }
    }).catch(() => {});
  }, [accessToken]);

  useEffect(() => {
    generateBriefing();
  }, [projects]);

  // Expose checkAchievements for parent component
  React.useEffect(() => {
    (window as any).__quanticleCheckAchievements = checkAchievements;
    return () => { delete (window as any).__quanticleCheckAchievements; };
  }, [checkAchievements]);

  return (
    <div className="space-y-6 animate-fade-in text-[#E8F4F8]">
      
      {/* WHAT'S NEXT ACTION CARD */}
      {accessToken && dailyGoals.length === 0 ? (
        <div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-4 mb-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
            <span>🎯</span> Today's Research Goals
          </h3>
          <div className="flex flex-col gap-2">
            {[1,2,3].map(i => (
              <div key={i} className="h-10 bg-[#2a3050]/50 rounded-lg animate-pulse" />
            ))}
          </div>
        </div>
      ) : dailyGoals.length > 0 && (
        <div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <span>🎯</span> Today's Research Goals
            </h3>
            <svg width="36" height="36" viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="14" fill="none" stroke="#2a3050" strokeWidth="3"/>
              <circle cx="18" cy="18" r="14" fill="none" stroke="#00C2A8" strokeWidth="3"
                strokeDasharray={`${(dailyGoals.filter(g => g.done).length / Math.max(1, dailyGoals.length)) * 87.96} 87.96`}
                strokeLinecap="round" transform="rotate(-90 18 18)"
                style={{ transition: 'stroke-dasharray 0.5s ease' }}/>
              <text x="18" y="22" textAnchor="middle" fill="white" fontSize="10" fontWeight="bold">
                {dailyGoals.filter(g => g.done).length}/{dailyGoals.length}
              </text>
            </svg>
          </div>
          <div className="flex flex-col gap-2">
            {dailyGoals.map(goal => (
              <div key={goal.id} className={`flex items-center gap-3 p-2 rounded-lg ${goal.done ? 'opacity-50' : 'bg-[#0a0e27]/50'}`}>
                <span className="text-lg">{goal.icon}</span>
                <span className={`text-sm flex-1 ${goal.done ? 'line-through text-gray-500' : 'text-gray-200'}`}>{goal.label}</span>
                {goal.done
                  ? <span className="text-[#00C2A8]">✓</span>
                  : <span className="text-[10px] font-mono text-[#00C2A8] bg-[#00C2A8]/10 px-1.5 py-0.5 rounded">+{goal.xp} XP</span>
                }
              </div>
            ))}
          </div>
          {allGoalsDone && (
            <div className="mt-3 p-2 bg-emerald-900/30 border border-emerald-700/40 rounded-lg text-center">
              <p className="text-emerald-400 text-sm font-bold">🎉 All done! +30 bonus XP</p>
            </div>
          )}
        </div>
      )}

      {(() => {
        const hasPapers = papers.length > 0;
        const hasProjects = projects.length > 0;
        const hasLogs = recentLogs.length > 0;
        const hasGapSearch = false; // Would need a prop from parent

        let suggestion: { title: string; desc: string; button: string; tab: string };
        if (!hasPapers) {
          suggestion = { title: "Add your first paper", desc: "Start by adding a paper you've read. Quanticle will summarize it and connect it to your research.", button: "Add a paper", tab: "papers" };
        } else if (!hasProjects) {
          suggestion = { title: "Create a research project", desc: "Create your first research project to organize your work.", button: "Create project", tab: "projects" };
        } else if (!hasLogs) {
          suggestion = { title: "Log your first experiment", desc: "Even a failed one is valuable data. Log your first experiment to start building your research record.", button: "Log an experiment", tab: "projects" };
        } else {
          suggestion = { title: "Ready to synthesize", desc: "Your papers and logs are ready to be synthesized. Run a GAP analysis or start writing.", button: "Find my gap", tab: "synthesis" };
        }

        return (
          <div className="bg-[#071420] border-2 border-[#1A3347] border-l-4 border-l-[#00C2A8] p-5 flex items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-full bg-[#00C2A8]/10 border border-[#00C2A8]/30 flex items-center justify-center flex-shrink-0">
                <Target className="w-5 h-5 text-[#00C2A8]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white font-display">🎯 {suggestion.title}</h3>
                <p className="text-xs text-[#7BA3B8] mt-0.5 max-w-xl">{suggestion.desc}</p>
              </div>
            </div>
            <button
              onClick={() => onSelectTab(suggestion.tab)}
              className="px-4 py-2 bg-[#00C2A8] text-slate-950 font-bold text-xs font-mono uppercase tracking-wider hover:bg-[#00C2A8]/90 transition-all flex items-center gap-1.5 flex-shrink-0 cursor-pointer"
            >
              {suggestion.button} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Cross-tool recommendations */}
      <CrossToolRecommendations
        papersCount={papers.length}
        logsCount={recentLogs.length}
        protocolsCount={protocolsCount}
        projectsCount={projects.length}
        hypothesesCount={0}
        onNavigate={onSelectTab}
      />
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold font-display tracking-tight text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-nt-primary" />
            Workspace Research Dashboard
          </h2>
          <p className="text-xs text-[#7BA3B8]">Guided scientific progress metrics, personalized study timeline, and AI insights.</p>
        </div>
        
        <button
          onClick={generateBriefing}
          disabled={loadingBriefing}
          className="px-4 py-2 bg-[#0C1F30] border border-[#1A3347] hover:border-nt-primary/30 hover:text-nt-primary text-xs font-mono font-bold uppercase transition-all flex items-center gap-1.5 focus:outline-none disabled:opacity-40"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingBriefing ? "animate-spin" : ""}`} />
          Recalibrate Briefing
        </button>
      </div>

      {/* THREE-COLUMN MASTER GRID LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: RESEARCH ROADMAP (PERMANENT VERTICAL PROGRESS TIMELINE) */}
        <div className="lg:col-span-5 bg-[#071420] border-2 border-[#1A3347] p-6 space-y-4">
          <div className="border-b border-[#1A3347] pb-3">
            <h3 className="text-xs font-black font-mono uppercase tracking-widest text-white flex items-center gap-2">
              <ClipboardCheck className="w-4.5 h-4.5 text-nt-primary" />
              Scientific Roadmap Tracker
            </h3>
            <p className="text-[11px] text-[#7BA3B8] mt-1">
              Your step-by-step progress guide tailored to systematic research methods.
            </p>
          
          {/* Preprint Alerts */}
          <div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                📋 Preprint Alerts
                {preprints.filter(p => p.match_score >= 3).length > 0 && (
                  <span className="bg-red-500/20 text-red-400 text-[9px] px-1.5 py-0.5 rounded-full font-mono">
                    {preprints.filter(p => p.match_score >= 3).length} new
                  </span>
                )}
              </h3>
            </div>
            {preprintLoading ? (
              <div className="text-xs text-gray-500 animate-pulse">Checking bioRxiv...</div>
            ) : preprints.length === 0 ? (
              <div>
                <p className="text-xs text-gray-500 mb-2">Set a topic to get daily preprint alerts from bioRxiv.</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={preprintAlertTopic}
                    onChange={(e) => setPreprintAlertTopic(e.target.value)}
                    placeholder="e.g. CRISPR, quantum computing..."
                    className="flex-1 bg-[#0a0e27] border border-[#2a3050] rounded-lg px-3 py-1.5 text-xs text-gray-200 placeholder-gray-600 outline-none focus:border-[#00C2A8]/50"
                  />
                  <button
                    onClick={async () => {
                      if (!preprintAlertTopic.trim()) return;
                      setSettingAlert(true);
                      try {
                        await fetch('/api/alerts/preprints/set', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
                          body: JSON.stringify({ topic: preprintAlertTopic.trim() }),
                        });
                        setPreprintAlertTopic('');
                        // Reload preprints
                        const resp = await fetch('/api/alerts/preprints/new?days=7', {
                          headers: { Authorization: `Bearer ${accessToken}` },
                        });
                        const data = await resp.json();
                        if (data.preprints) setPreprints(data.preprints);
                      } catch { /* silent */ }
                      setSettingAlert(false);
                    }}
                    disabled={settingAlert || !preprintAlertTopic.trim()}
                    className="bg-[#00C2A8]/20 text-[#00C2A8] border border-[#00C2A8]/30 px-3 py-1.5 rounded-lg text-xs font-mono hover:bg-[#00C2A8]/30 transition-colors disabled:opacity-50"
                  >
                    {settingAlert ? '...' : 'Set Alert'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {preprints.slice(0, 8).map((p: any, i: number) => (
                  <div key={i} className="bg-[#0a0e27] rounded-lg p-2.5 border border-[#2a3050]">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[11px] text-gray-200 line-clamp-2 flex-1">{p.title}</p>
                      {p.match_score >= 3 && (
                        <span className="text-[9px] bg-emerald-900/30 text-emerald-400 px-1.5 py-0.5 rounded-full font-mono whitespace-nowrap">HIGH MATCH</span>
                      )}
                    </div>
                    <p className="text-[10px] text-gray-500 mt-1">{p.authors?.slice(0, 60)}{p.authors?.length > 60 ? '...' : ''}</p>
                    {p.published_date && <p className="text-[9px] text-gray-600 mt-0.5">{p.published_date}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
</div>

          {/* Timeline Node Chain */}
          <div className="relative pl-3.5 space-y-5 border-l border-[#1A3347] mt-4 ml-2">
            {stages.map((stage, idx) => {
              const status = roadmapStates[stage.id] || "Not started";
              const isComplete = status === "Complete";
              const isInProgress = status === "In progress";

              return (
                <div key={stage.id} className="relative group text-left">
                  
                  {/* Outer Pulsing Indicator Bullet representing node state */}
                  <div className={`absolute -left-[20px] top-1 w-3 h-3 border ${
                    isComplete 
                      ? "bg-nt-primary border-nt-primary" 
                      : isInProgress 
                        ? "bg-[#C8963E] border-[#C8963E] animate-pulse" 
                        : "bg-[#020B12] border-[#1A3347]"
                  }`} />

                  {/* Stage Details */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-mono font-black text-nt-text-muted uppercase">
                        STAGE 0{idx + 1} · {stage.duration}
                      </span>
                      <span className={`text-[8px] font-mono uppercase py-0.5 px-2 ${
                        isComplete 
                          ? "bg-nt-primary/10 text-nt-primary" 
                          : isInProgress 
                            ? "bg-[#C8963E]/10 text-nt-brass" 
                            : "bg-[#1A3347]/30 text-nt-text-muted"
                      }`}>
                        {status}
                      </span>
                    </div>

                    <h4 className="text-xs font-bold text-white uppercase font-display leading-tight">
                      {stage.title}
                    </h4>
                    <p className="text-[10px] text-[#7BA3B8] leading-relaxed">
                      {stage.desc}
                    </p>

                    {/* Action button corresponding to roadmap node */}
                    <div className="pt-1.5">
                      <button
                        onClick={() => handleStageClick(stage.id)}
                        className={`px-3 py-1 text-[9px] font-mono font-bold uppercase transition-all flex items-center gap-1.5 focus:outline-none ${
                          isComplete
                            ? "bg-[#1A3347]/30 border border-[#1A3347] text-nt-text-sec hover:border-nt-primary"
                            : "bg-[#0C1F30] border border-[#1A3347] text-nt-primary hover:border-nt-primary"
                        }`}
                      >
                        {isComplete ? "Review Work" : status === "In progress" ? "Continue Stage" : "Begin Stage"}
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: MAIN WORKSPACE SUMMARY AREA (STATS, BRIEFINGS & CHRONICLES) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* RECENT ACTIVITY CARDS — replaces the old stats row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Last paper added */}
            <div className="bg-[#071420] border-2 border-[#1A3347] p-4 flex flex-col justify-between hover:border-nt-primary/30 transition-all group">
              <div>
                <div className="flex items-center gap-1.5 text-[9px] uppercase font-bold text-[#4A9EBF] font-mono tracking-wider">
                  <BookOpen className="w-3 h-3" /> Latest Paper
                </div>
                {papers.length > 0 ? (
                  <>
                    <p className="text-xs font-bold text-white mt-1.5 line-clamp-1 leading-tight">{papers[papers.length - 1].title}</p>
                    <p className="text-[9px] text-[#3D6478] font-mono mt-1">Saved {papers[papers.length - 1].year ? `(${papers[papers.length - 1].year})` : "recently"}</p>
                  </>
                ) : (
                  <p className="text-[10px] text-[#3D6478] mt-2 italic">No papers yet</p>
                )}
              </div>
              {papers.length > 0 && (
                <button onClick={() => onSelectTab("papers")} className="text-[9px] text-nt-primary font-mono mt-2 text-left hover:underline cursor-pointer">→ View</button>
              )}
            </div>

            {/* Last experiment logged */}
            <div className="bg-[#071420] border-2 border-[#1A3347] p-4 flex flex-col justify-between hover:border-nt-primary/30 transition-all group">
              <div>
                <div className="flex items-center gap-1.5 text-[9px] uppercase font-bold text-[#C8963E] font-mono tracking-wider">
                  <FileText className="w-3 h-3" /> Latest Log
                </div>
                {recentLogs.length > 0 ? (
                  <>
                    <p className="text-xs font-bold text-white mt-1.5 line-clamp-1 leading-tight">{recentLogs[recentLogs.length - 1].hypothesis}</p>
                    <p className="text-[9px] text-[#3D6478] font-mono mt-1">{recentLogs[recentLogs.length - 1].date || "Recently"}</p>
                  </>
                ) : (
                  <p className="text-[10px] text-[#3D6478] mt-2 italic">No logs yet</p>
                )}
              </div>
              {recentLogs.length > 0 && (
                <button onClick={() => onSelectTab("projects")} className="text-[9px] text-nt-primary font-mono mt-2 text-left hover:underline cursor-pointer">→ View</button>
              )}
            </div>

            {/* Last protocol generated */}
            <div className="bg-[#071420] border-2 border-[#1A3347] p-4 flex flex-col justify-between hover:border-nt-primary/30 transition-all group">
              <div>
                <div className="flex items-center gap-1.5 text-[9px] uppercase font-bold text-[#00C2A8] font-mono tracking-wider">
                  <ListPlus className="w-3 h-3" /> Latest Protocol
                </div>
                <p className="text-[10px] text-[#3D6478] mt-2 italic">
                  {protocolsCount > 0 ? `${protocolsCount} protocols generated` : "No protocols yet"}
                </p>
              </div>
              {protocolsCount > 0 && (
                <button onClick={() => onSelectTab("protocols")} className="text-[9px] text-nt-primary font-mono mt-2 text-left hover:underline cursor-pointer">→ View</button>
              )}
            </div>
          </div>

          {/* CENTRE BENTO CARD: AI DAILY BRIEFING PANEL — collapsible */}
          <div className="bg-[#071420] border-2 border-[#1A3347] p-6 space-y-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-nt-primary">
                  <Calendar className="w-4 h-4" />
                  <h3 className="text-xs font-bold font-display uppercase tracking-widest text-[#E8F4F8]">
                    Personalized Daily Research Briefing
                  </h3>
                </div>
                <p className="text-[11px] text-[#7BA3B8]">Context-aware literature forecasts generated from your active logs and project models.</p>
              </div>
              <button onClick={toggleBriefingCollapsed} className="text-[#3D6478] hover:text-nt-primary transition-colors cursor-pointer flex-shrink-0" title={briefingCollapsed ? "Expand" : "Collapse"}>
                {briefingCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            </div>

            {!briefingCollapsed && (
              <>
                <div className="bg-[#020B12] border border-[#1A3347] p-5 flex-1 min-h-[160px] max-h-[350px] overflow-y-auto scrollbar-thin scroll-smooth select-text leading-relaxed">
                  {loadingBriefing ? (
                    <div className="h-full flex flex-col items-center justify-center space-y-4 text-center py-10">
                      <div className="relative w-14 h-14 flex items-center justify-center">
                        <div className="absolute inset-0 rounded-full border border-nt-primary/30 sonar-ring" />
                        <Compass className="w-6 h-6 text-nt-primary animate-spin" />
                      </div>
                      <p className="text-[10px] text-[#C8963E] font-mono animate-pulse uppercase tracking-wider">Synthesizing Daily Intelligence...</p>
                    </div>
                  ) : briefing ? (
                    <>
                      <StreamText text={briefing} markdown={true} />
                      {briefingFollowUps.length > 0 && (
                        <div className="mt-3">
                          <FollowUpChips
                            questions={briefingFollowUps}
                            onAsk={(q) => window.dispatchEvent(new CustomEvent('helix-prefill', { detail: { question: q } }))}
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-[#3D6478] italic">Calibration offline. Click "Recalibrate Briefing" to generate your daily report.</p>
                  )}
                </div>

                <div className="flex justify-between items-center text-[9px] text-[#3D6478] font-mono border-t border-[#1A3347] pt-3">
                  <span>POWERED BY QUANTICLE INTELLIGENCE</span>
                  <span className="flex items-center gap-1 text-nt-primary">
                    <span className="w-1.5 h-1.5 rounded-full bg-nt-primary inline-block animate-ping" />
                    STATUS: SYNCED
                  </span>
                </div>
              </>
            )}
          </div>

          {/* LOWER BENTO ROW: PUBMED TRENDS & LAB CHRONICLES */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* PUBMED LIVE TRENDS PANEL */}
            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4 flex-1">
              <div className="space-y-1">
                <h4 className="text-[10px] text-[#C8963E] font-bold font-mono uppercase tracking-widest">PubMed Live Search</h4>
                <p className="text-[9px] text-[#7BA3B8] leading-tight">Academic search mapping: <span className="text-nt-primary font-mono font-bold">"{searchQuery || "No search query"}"</span></p>
              </div>

              <div className="space-y-3 pt-1">
                {loadingPubmed ? (
                  <div className="space-y-2 py-4">
                    <div className="h-10 bg-[#0C1F30] animate-pulse" />
                    <div className="h-10 bg-[#0C1F30] animate-pulse" />
                  </div>
                ) : pubmedResults.length > 0 ? (
                  pubmedResults.map((paper) => (
                    <div key={paper.id} className="bg-[#020B12] border border-[#1A3347] p-2.5 space-y-1 hover:border-nt-primary/35 transition-all">
                      <h5 className="text-[11px] font-bold text-white font-display line-clamp-1 leading-normal uppercase">{paper.title}</h5>
                      <div className="flex justify-between items-center text-[9px] text-[#7BA3B8] font-mono">
                        <span>{paper.authors}</span>
                        <span>{paper.journal} ({paper.year})</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-[10px] text-[#3D6478] italic">No biomedical literature references resolved.</p>
                )}
              </div>
            </div>

            {/* RECENT LAB ACTIVITY LOGS */}
            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-3 flex-1">
              <h4 className="text-[10px] text-[#E8F4F8] font-bold font-mono uppercase tracking-wider">Your Lab Activity Feed</h4>
              
              <div className="space-y-2">
                {activities.map((activity) => (
                  <div key={activity.id} className="flex items-start gap-2 text-[10px]">
                    <div className={`w-1.5 h-1.5 rounded-full mt-1.5 ${
                      activity.type === "project" ? "bg-nt-primary" 
                      : activity.type === "log" ? "bg-[#C8963E]" 
                      : activity.type === "paper" ? "bg-[#4A9EBF]" 
                      : "bg-[#7BA3B8]"
                    }`} />
                    <div className="flex-1">
                      <p className="text-[#E8F4F8] leading-tight">{activity.text}</p>
                      <p className="text-[#3D6478] font-mono text-[8px] mt-0.5">{activity.time}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* LEARN THIS LESSON HISTORY */}
          {lessonHistory.length > 0 && (
            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-[10px] text-[#00C2A8] font-bold font-mono uppercase tracking-wider">Learn This Lesson History</h4>
                <span className="text-[8px] text-[#7BA3B8] font-mono">{lessonHistory.length} lessons completed</span>
              </div>
              
              <div className="space-y-2">
                {lessonHistory.slice(-5).reverse().map((lesson: any, idx: number) => (
                  <div key={idx} className="bg-[#020B12] border border-[#1A3347] p-3 flex items-center justify-between hover:border-[#00C2A8]/30 transition-all">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${lesson.completed ? "bg-[#00C2A8]" : "bg-[#C8963E]"}`} />
                      <div>
                        <p className="text-[11px] font-bold text-white">{lesson.title}</p>
                        <p className="text-[9px] text-[#7BA3B8] font-mono">{lesson.tool_name} · {lesson.steps?.length || 0} steps</p>
                      </div>
                    </div>
                    <span className="text-[8px] text-[#3D6478] font-mono">
                      {new Date(lesson.created_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AUTOPILOT CARD — Task 5: Two-loop autoresearch */}
          {activityByDate && (
          <div className="bg-[#071420] border-2 border-[#1A3347] rounded-xl p-4 mb-4">
            <ActivityHeatmap activityByDate={activityByDate} compact={true} />
          </div>
        )}          {projects.length > 0 && recentLogs.length >= 3 && papers.length >= 2 && (
            <div className="bg-[#071420] border-2 border-purple-700/30 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BrainCircuit className="w-4 h-4 text-purple-400" />
                  <h4 className="text-[10px] text-purple-400 font-bold font-mono uppercase tracking-wider">Research Autopilot</h4>
                </div>
                <button
                  onClick={handleRunAutopilot}
                  disabled={autopilotLoading}
                  className="px-2 py-1 bg-purple-950/40 border border-purple-700/40 hover:bg-purple-900/60 text-[9px] font-mono uppercase tracking-wider text-purple-300 hover:text-purple-200 transition-all disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <Zap className={`w-3 h-3 ${autopilotLoading ? "animate-spin" : ""}`} />
                  {autopilotLoading ? "Analyzing..." : "Run Synthesis"}
                </button>
              </div>
              <p className="text-[10px] text-[#7BA3B8] leading-relaxed">
                You have {recentLogs.length} experiment logs and {papers.length} papers. Run synthesis for a visual evidence dashboard with key patterns, recommended experiments, and a publication readiness check.
              </p>
              {/* TrustBadge integration for autopilot result */}
              {autopilotResult && (
                <div className="space-y-2 mt-2">
                  <TrustBadge
                    level={autopilotResult.readiness_score >= 70 ? 'verified' : autopilotResult.readiness_score >= 40 ? 'partial' : 'low'}
                    verifiedCount={autopilotResult.readiness_score}
                    totalCount={100}
                    compact={true}
                    tooltip="Publication readiness score based on experiment coverage and evidence strength"
                  />
                </div>
              )}
            </div>
          )}

          {/* Autopilot visual dashboard when result is available */}
          {autopilotResult && autopilotOpen && (
            <div className="bg-[#071420] border-2 border-purple-700/30 p-5 space-y-4 mt-2 animate-fade-in">
              <div className="flex items-center gap-2 mb-2">
                <BrainCircuit className="w-4 h-4 text-purple-400" />
                <h4 className="text-[10px] text-purple-400 font-bold font-mono uppercase tracking-wider">Evidence Synthesis Dashboard</h4>
              </div>
              {/* Readiness gauge */}
              <div className="flex items-center gap-4">
                <div className="relative w-20 h-20 flex-shrink-0">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    <circle cx="50" cy="50" r="42" fill="none" stroke="#1A3347" strokeWidth="10" />
                    <circle cx="50" cy="50" r="42" fill="none" stroke={autopilotResult.readiness_score >= 70 ? '#00C2A8' : autopilotResult.readiness_score >= 40 ? '#C8963E' : '#EF4444'} strokeWidth="10" strokeDasharray={`${(autopilotResult.readiness_score / 100) * 263.9} 263.9`} strokeLinecap="round" className="transition-all duration-1000" />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-sm font-black text-white font-mono">{autopilotResult.readiness_score}%</span>
                  </div>
                </div>
                <div className="flex-1 space-y-1.5">
                  {autopilotResult.evidence_gaps && autopilotResult.evidence_gaps.length > 0 && (
                    <div>
                      <p className="text-[8px] text-amber-400 font-mono uppercase tracking-wider font-bold">Evidence Gaps</p>
                      {autopilotResult.evidence_gaps.slice(0, 3).map((gap: string, i: number) => (
                        <p key={i} className="text-[10px] text-[#7BA3B8] flex items-start gap-1">
                          <span className="text-amber-400">→</span> {gap}
                        </p>
                      ))}
                    </div>
                  )}
                  {/* One-click protocol starter */}
                  {autopilotResult.next_experiment && (
                    <button
                      onClick={() => window.dispatchEvent(new CustomEvent('helix-prefill', { detail: { question: autopilotResult.next_experiment } }))}
                      className="mt-2 px-3 py-1 bg-[#00C2A8]/20 border border-[#00C2A8]/40 text-[#00C2A8] hover:bg-[#00C2A8]/30 text-[9px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <ListPlus className="w-3 h-3" /> Start Protocol: "{autopilotResult.next_experiment.substring(0, 40)}..."
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* RESEARCH MEMORY — only show if ≥3 memories */}
          {memories.length >= 3 && (
            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-teal-400" />
                  <h4 className="text-[10px] text-teal-400 font-bold font-mono uppercase tracking-wider">Research Memory</h4>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={memorySearch}
                    onChange={(e) => { setMemorySearch(e.target.value); setMemorySearchResults(null); }}
                    onKeyDown={(e) => e.key === "Enter" && handleMemorySearch()}
                    placeholder="Search memories..."
                    className="w-24 bg-slate-950 border border-[#1A3347] px-1.5 py-0.5 text-[8px] text-slate-300 placeholder-slate-600 focus:outline-none focus:border-teal-500/40 font-mono"
                  />
                  <button
                    onClick={handleMemorySearch}
                    className="p-0.5 bg-[#0C1F30] border border-[#1A3347] hover:border-teal-500/30 text-[#7BA3B8] hover:text-teal-400 transition-all cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="space-y-1.5 min-h-[40px]">
                {memorySearchResults !== null ? (
                  memorySearchResults.length > 0 ? (
                    memorySearchResults.map((mem: any, i: number) => (
                      <div key={i} className="flex items-center gap-1.5 text-[9px] font-mono text-slate-300 bg-slate-950 p-1.5 border border-slate-800">
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          mem.memory_type === "insight" ? "bg-teal-400" :
                          mem.memory_type === "method" ? "bg-amber-400" :
                          mem.memory_type === "result" ? "bg-purple-400" :
                          "bg-emerald-400"
                        }`} />
                        <span className="flex-1 truncate">{mem.content}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[9px] text-slate-500 italic">No memories found</p>
                  )
                ) : memoriesLoading ? (
                  <p className="text-[9px] text-slate-500 font-mono animate-pulse">Loading memories...</p>
                ) : (
                  memories.slice(0, 5).map((mem: any, i: number) => (
                    <div key={i} className="flex items-center gap-1.5 text-[9px] font-mono text-slate-300 bg-slate-950 p-1.5 border border-slate-800">
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        mem.memory_type === "insight" ? "bg-teal-400" :
                        mem.memory_type === "method" ? "bg-amber-400" :
                        mem.memory_type === "result" ? "bg-purple-400" :
                        "bg-emerald-400"
                      }`} />
                      <span className="flex-1 truncate">{mem.content}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TOAST NOTIFICATIONS */}
          {toastAchievements.length > 0 && (
            <div className="fixed top-4 right-4 z-50 space-y-2">
              {toastAchievements.map((achId, idx) => {
                const meta = (() => {
                  const m: Record<string, { icon: string; name: string }> = {
                    first_paper: { icon: '📄', name: 'First Paper' },
                    five_papers: { icon: '📚', name: 'Growing Library' },
                    first_protocol: { icon: '🧪', name: 'Protocol Master' },
                    first_lesson: { icon: '🎓', name: 'Eager Learner' },
                    deep_researcher: { icon: '🔭', name: 'Deep Diver' },
                    peer_reviewer: { icon: '🔍', name: 'Peer Reviewer' },
                    memory_builder: { icon: '🧠', name: 'Memory Builder' },
                    autopilot: { icon: '🚀', name: 'On Autopilot' },
                    literature_surveyor: { icon: '🗺️', name: 'Literature Surveyor' },
                    ten_logs: { icon: '📓', name: 'Lab Veteran' },
                  };
                  return m[achId] || { icon: '🏆', name: achId };
                })();
                return (
                  <div
                    key={idx}
                    className="bg-teal-900/90 border border-teal-500/40 px-4 py-3 rounded-lg shadow-xl flex items-center gap-3 animate-fade-in"
                  >
                    <span className="text-lg">{meta.icon}</span>
                    <div>
                      <span className="text-[10px] font-bold text-white font-mono block">✓ {meta.name} unlocked!</span>
                    </div>
                    <button
                      onClick={() => setToastAchievements(prev => prev.filter((_, i) => i !== idx))}
                      className="text-teal-300 hover:text-white ml-2 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* RESEARCH MEMORY — Task 6: Cross-session insight storage */}
          <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-teal-400" />
                <h4 className="text-[10px] text-teal-400 font-bold font-mono uppercase tracking-wider">Research Memory</h4>
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={memorySearch}
                  onChange={(e) => { setMemorySearch(e.target.value); setMemorySearchResults(null); }}
                  onKeyDown={(e) => e.key === "Enter" && handleMemorySearch()}
                  placeholder="Search memories..."
                  className="w-24 bg-slate-950 border border-[#1A3347] px-1.5 py-0.5 text-[8px] text-slate-300 placeholder-slate-600 focus:outline-none focus:border-teal-500/40 font-mono"
                />
                <button
                  onClick={handleMemorySearch}
                  className="p-0.5 bg-[#0C1F30] border border-[#1A3347] hover:border-teal-500/30 text-[#7BA3B8] hover:text-teal-400 transition-all cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                </button>
              </div>
            </div>
            <div className="space-y-1.5 min-h-[40px]">
              {memorySearchResults !== null ? (
                memorySearchResults.length > 0 ? (
                  memorySearchResults.map((mem: any, i: number) => (
                    <div key={i} className="flex items-center gap-1.5 text-[9px] font-mono text-slate-300 bg-slate-950 p-1.5 border border-slate-800">
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        mem.memory_type === "insight" ? "bg-teal-400" :
                        mem.memory_type === "method" ? "bg-amber-400" :
                        mem.memory_type === "result" ? "bg-purple-400" :
                        "bg-emerald-400"
                      }`} />
                      <span className="flex-1 truncate">{mem.content}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-[9px] text-slate-500 italic">No memories found</p>
                )
              ) : memoriesLoading ? (
                <p className="text-[9px] text-slate-500 font-mono animate-pulse">Loading memories...</p>
              ) : memories.length > 0 ? (
                memories.slice(0, 5).map((mem: any, i: number) => (
                  <div key={i} className="flex items-center gap-1.5 text-[9px] font-mono text-slate-300 bg-slate-950 p-1.5 border border-slate-800">
                    <span className={`w-1.5 h-1.5 rounded-full ${
                      mem.memory_type === "insight" ? "bg-teal-400" :
                      mem.memory_type === "method" ? "bg-amber-400" :
                      mem.memory_type === "result" ? "bg-purple-400" :
                      "bg-emerald-400"
                    }`} />
                    <span className="flex-1 truncate">{mem.content}</span>
                  </div>
                ))
              ) : (
                <p className="text-[9px] text-slate-500 italic">AI insights will appear here automatically</p>
              )}
            </div>
          </div>

          {/* TODAY'S BRIEFING — Feature 1 */}
          <div className="bg-[#071420] border-2 border-[#1A3347] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sun className="w-4 h-4 text-amber-400" />
                <h4 className="text-[10px] text-amber-400 font-bold font-mono uppercase tracking-wider">Today's Briefing</h4>
              </div>
              <div className="flex items-center gap-1.5">                  {/* Briefing schedule toggle — Task 8 */}
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleToggleBriefingSchedule(!briefingScheduled)}
                    className={`px-1.5 py-1 text-[8px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer border ${
                      briefingScheduled 
                        ? "bg-amber-500/10 border-amber-500/30 text-amber-400" 
                        : "bg-[#0C1F30] border-[#1A3347] text-[#7BA3B8] hover:text-amber-400"
                    }`}
                    title={briefingScheduled ? `Scheduled for ${briefingTime} daily` : "Schedule daily briefing"}
                  >
                    <Clock className="w-3 h-3 inline mr-0.5" />
                    {briefingScheduled ? "Scheduled" : "Schedule"}
                  </button>
                  {briefingScheduled && (
                    <>
                      <input
                        type="time"
                        value={briefingTime}
                        onChange={(e) => {
                          setBriefingTime(e.target.value);
                          localStorage.setItem("quanticle_briefing_schedule", JSON.stringify({ enabled: true, time: e.target.value }));
                          if (accessToken) {
                            fetchWithErrorHandling("/api/briefing/schedule", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ enabled: true, time: e.target.value })
                            }, accessToken);
                          }
                        }}
                        className="w-16 bg-slate-950 border border-[#1A3347] px-1 py-0.5 text-[8px] text-amber-400 font-mono focus:outline-none focus:border-amber-500/40"
                      />
                      <span className="text-[7px] text-teal-400 font-mono truncate max-w-[130px]">Briefing scheduled for {briefingTime} daily ✓</span>
                    </>
                  )}
                </div>
                <button
                  onClick={() => fetchTodaysBriefing()}
                  disabled={loadingTodaysBriefing}
                  className="px-2 py-1 bg-[#0C1F30] border border-[#1A3347] hover:border-amber-500/30 text-[9px] font-mono uppercase tracking-wider text-[#7BA3B8] hover:text-amber-400 transition-all disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingTodaysBriefing ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>
            </div>

            <div className="bg-[#020B12] border border-[#1A3347] p-4 min-h-[100px]">
              {loadingTodaysBriefing && !cachedBriefing ? (
                <div className="flex items-center justify-center h-full py-6">
                  <div className="flex items-center gap-2 text-[10px] text-amber-400 font-mono">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Gathering your briefing...
                  </div>
                </div>
              ) : todaysBriefing ? (
                <div className="space-y-3">
                  <p className="text-[11px] text-[#E8F4F8] leading-relaxed font-sans">{todaysBriefing}</p>
                  <div className="flex justify-between items-center text-[8px] text-[#3D6478] font-mono border-t border-[#1A3347]/40 pt-2">
                    <span>Generated {new Date().toLocaleString()}</span>
                    <span className="text-amber-500">✦ Based on your saved work</span>
                  </div>
                </div>
              ) : cachedBriefing ? (
                <div className="space-y-3">
                  <p className="text-[11px] text-[#E8F4F8] leading-relaxed font-sans opacity-80">{cachedBriefing}</p>
                  {loadingTodaysBriefing && (
                    <div className="text-[9px] text-amber-400 font-mono animate-pulse">Refreshing in background...</div>
                  )}
                  <div className="flex justify-between items-center text-[8px] text-[#3D6478] font-mono border-t border-[#1A3347]/40 pt-2">
                    <span>Cached version</span>
                    <span className="text-amber-500">✦ Refresh for latest</span>
                  </div>
                </div>
              ) : todaysBriefingError ? (
                <div className="flex items-center justify-center h-full py-6">
                  <p className="text-[10px] text-rose-400 font-mono">Couldn't generate briefing right now. Try refreshing.</p>
                </div>
              ) : projects.length === 0 && papers.length === 0 && recentLogs.length === 0 ? (
                <div className="flex items-center justify-center h-full py-6">
                  <p className="text-[10px] text-[#3D6478] font-mono text-center">Add a project or lab entry to get your first daily briefing.</p>
                </div>
              ) : (
                <div className="flex items-center justify-center h-full py-6">
                  <p className="text-[10px] text-[#3D6478] font-mono">Click Refresh to generate your briefing.</p>
                </div>
              )}
            </div>
          </div>

        </div>

      </div>

      {/* AUTOPILOT RESULT MODAL */}
      {autopilotOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-purple-500/30 rounded-2xl w-full max-w-lg max-h-[80vh] overflow-hidden shadow-2xl">
            <div className="bg-[#0C1F30] p-4 border-b border-[#1A3347] flex justify-between items-center">
              <h3 className="font-bold text-slate-100 flex items-center gap-2 text-xs">
                <BrainCircuit className="w-4 h-4 text-purple-400" />
                Autopilot Synthesis Report
              </h3>
              <button
                onClick={() => setAutopilotOpen(false)}
                className="px-2 py-1 bg-slate-800 text-slate-300 hover:text-white rounded cursor-pointer text-[10px] uppercase font-bold"
              >
                Close
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3 text-left max-h-[65vh]">
              {autopilotLoading ? (
                <div className="flex items-center justify-center py-10">
                  <div className="flex items-center gap-2 text-[10px] text-purple-400 font-mono animate-pulse">
                    <BrainCircuit className="w-4 h-4 animate-spin" />
                    {autopilotStep || "Analyzing experiment logs and papers..."}
                  </div>
                </div>
              ) : autopilotResult ? (
                <>
                  {/* Readiness Score with progress bar */}
                  {autopilotResult.readiness_score !== undefined && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <span className={`px-2 py-1 text-[9px] font-black uppercase tracking-wider rounded border ${
                          autopilotResult.readiness_score >= 70 ? 'bg-emerald-950 text-emerald-400 border-emerald-500/30' :
                          autopilotResult.readiness_score >= 40 ? 'bg-amber-950 text-amber-400 border-amber-500/30' :
                          'bg-rose-950 text-rose-400 border-rose-500/30'
                        }`}>
                          Readiness: {autopilotResult.readiness_score}/100
                        </span>
                      </div>
                      <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800">
                        <div 
                          className="bg-teal-400 h-full transition-all duration-500"
                          style={{ width: `${autopilotResult.readiness_score}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Inner Loop Summary */}
                  {autopilotResult.inner_loop_summary && (
                    <div className="bg-slate-950 p-3 border border-[#1A3347] rounded-xl">
                      <span className="text-[8px] font-bold text-cyan-400 font-mono uppercase tracking-widest block mb-1">Inner Loop — What Was Tried</span>
                      <p className="text-[11px] text-slate-300 leading-relaxed">{autopilotResult.inner_loop_summary}</p>
                    </div>
                  )}

                  {/* Outer Loop Synthesis */}
                  {autopilotResult.outer_loop_synthesis && (
                    <div className="bg-slate-950 p-3 border border-[#1A3347] rounded-xl">
                      <span className="text-[8px] font-bold text-purple-400 font-mono uppercase tracking-widest block mb-1">Outer Loop — Emerging Story</span>
                      <p className="text-[11px] text-slate-300 leading-relaxed">{autopilotResult.outer_loop_synthesis}</p>
                    </div>
                  )}

                  {/* Next Experiment */}
                  {autopilotResult.next_experiment && (
                    <div className="bg-slate-950 p-3 border border-[#1A3347] rounded-xl">
                      <span className="text-[8px] font-bold text-amber-400 font-mono uppercase tracking-widest block mb-1">Next Experiment</span>
                      <p className="text-[11px] text-slate-300 leading-relaxed">{autopilotResult.next_experiment}</p>
                    </div>
                  )}

                  {/* Evidence Gaps */}
                  {autopilotResult.evidence_gaps && autopilotResult.evidence_gaps.length > 0 && (
                    <div className="bg-slate-950 p-3 border border-[#1A3347] rounded-xl">
                      <span className="text-[8px] font-bold text-rose-400 font-mono uppercase tracking-widest block mb-1">Evidence Gaps</span>
                      <ul className="list-disc list-inside space-y-1">
                        {autopilotResult.evidence_gaps.map((gap: string, i: number) => (
                          <li key={i} className="text-[10px] text-slate-300 leading-relaxed">{gap}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[10px] text-rose-400 font-mono">Failed to run synthesis. Ensure you have enough experiment logs and papers.</p>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
