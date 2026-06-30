import React, { useState, useEffect, useRef } from "react";
import { Milestone, Calendar, ChevronRight, CheckSquare, Square, RefreshCw, Compass, AlertCircle, Sparkles, Download, Edit2, X } from "lucide-react";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Cell } from "recharts";
import html2canvas from "html2canvas";

interface MilestoneItem {
  id: string;
  weeks: string;
  title: string;
  description: string;
  tool_id: string;
  completed: boolean;
  startDate?: string;
  endDate?: string;
  status?: "not_started" | "in_progress" | "completed";
}

interface ResearchTimelineProps {
  projects: any[];
  activeTab: string;
  onSelectTab: (tab: any) => void;
  profile: any;
}

export default function ResearchTimeline({ projects, activeTab, onSelectTab, profile }: ResearchTimelineProps) {
  const { accessToken } = useAuth();
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [experienceLevel, setExperienceLevel] = useState<string>("high_school");
  const [targetDate, setTargetDate] = useState<string>("2026-10-31");
  const [loading, setLoading] = useState<boolean>(false);
  const [timeline, setTimeline] = useState<MilestoneItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"timeline" | "gantt">("timeline");
  const [editingMilestone, setEditingMilestone] = useState<string | null>(null);
  const ganttRef = useRef<HTMLDivElement>(null);

  // Auto-select first project if available
  useEffect(() => {
    if (projects.length > 0 && !selectedProjectId) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  // Load timeline from localStorage when selectedProjectId changes
  useEffect(() => {
    if (selectedProjectId) {
      const saved = localStorage.getItem(`quanticle_timeline_${selectedProjectId}`);
      if (saved) {
        try {
          setTimeline(JSON.parse(saved));
          setError(null);
        } catch (e) {
          console.error("Failed to parse saved timeline", e);
        }
      } else {
        setTimeline([]);
      }
    } else {
      setTimeline([]);
    }
  }, [selectedProjectId]);

  const activeProject = projects.find(p => p.id === selectedProjectId);

  const handleGenerateTimeline = async () => {
    if (!selectedProjectId) {
      setError("Please select a research project first.");
      return;
    }
    setLoading(true);
    setError(null);

    const projectObj = projects.find(p => p.id === selectedProjectId);
    const topic = projectObj ? projectObj.title : "General Scientific Exploration";
    const description = projectObj ? projectObj.description : "";

    const systemPrompt = "You are an expert scientific academic planner. Create a personalized, highly structured research timeline. Generate exactly 7 chronological milestones spanning weeks 1 to 16. Return ONLY a valid JSON array of objects. Do not include markdown wraps or triple backticks. Format:\n[\n  {\n    \"id\": \"m1\",\n    \"weeks\": \"Week 1-2\",\n    \"title\": \"Define research question\",\n    \"description\": \"Formulate a clear PICO scientific question...\",\n    \"tool_id\": \"systematic\",\n    \"completed\": false\n  }\n]\nAssign tool_id values strictly from this set: ['systematic', 'papers', 'experimental_design', 'projects', 'simulation', 'data', 'meta', 'writing_assistant'].\nTailor the details to the topic, description, and experience level provided.";
    const userPrompt = `Project Title: "${topic}"\nDescription: "${description}"\nExperience Level: "${experienceLevel}"\nTarget Date: "${targetDate}"`;

    try {
      const response = await fetchWithErrorHandling<{ report: string }>("/api/ai/deep-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "research_timeline", inputs: { systemPrompt, projectTitle: activeProject?.title, experienceLevel, targetDate }, question: userPrompt })
      }, accessToken);

      if (response.success && response.data.report) {
        let text = response.data.report.trim();
        // Extract JSON block if AI formatted it with code block
        if (text.startsWith("```")) {
          const match = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
          if (match) text = match[1].trim();
        }
        
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          const formatted = parsed.map((m, idx) => ({
            id: m.id || `m-${idx + 1}`,
            weeks: m.weeks || `Week ${idx * 2 + 1}-${idx * 2 + 2}`,
            title: m.title || "Research Milestone",
            description: m.description || "Synthesize project parameters.",
            tool_id: m.tool_id || "systematic",
            completed: false
          }));
          setTimeline(formatted);
          localStorage.setItem(`quanticle_timeline_${selectedProjectId}`, JSON.stringify(formatted));
        } else {
          throw new Error("Invalid response schema from planner model.");
        }
      } else {
        throw new Error(response.userMessage || "Failed to contact planner services.");
      }
    } catch (err: any) {
      console.error(err);
      setError("AI generation failed. Please check your internet connection and API configuration.");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleCompleted = (milestoneId: string) => {
    const updated = timeline.map(m => {
      if (m.id === milestoneId) {
        const nextState = !m.completed;
        if (nextState) {
          // Trigger Helix mascot celebratory speech bubble event!
          const event = new CustomEvent("open-helix", {
            detail: {
              question: "Celebrate my milestone completion!"
            }
          });
          window.dispatchEvent(event);
        }
        return { ...m, completed: nextState };
      }
      return m;
    });

    setTimeline(updated);
    if (selectedProjectId) {
      localStorage.setItem(`quanticle_timeline_${selectedProjectId}`, JSON.stringify(updated));
    }
  };

  const progressPercentage = timeline.length > 0
    ? Math.round((timeline.filter(m => m.completed).length / timeline.length) * 100)
    : 0;

  // Transform timeline for Gantt chart
  const ganttData = timeline.map((m, idx) => {
    const weekMatch = m.weeks.match(/Week (\d+)(?:-(\d+))?/);
    const startWeek = weekMatch ? parseInt(weekMatch[1]) : idx * 2 + 1;
    const endWeek = weekMatch && weekMatch[2] ? parseInt(weekMatch[2]) : startWeek + 1;
    
    return {
      name: m.title,
      start: startWeek,
      end: endWeek,
      duration: endWeek - startWeek + 1,
      status: m.completed ? "completed" : (idx === 0 || (idx > 0 && timeline[idx - 1].completed) ? "in_progress" : "not_started"),
      id: m.id
    };
  });

  const handleExportGantt = async () => {
    if (ganttRef.current) {
      const canvas = await html2canvas(ganttRef.current);
      const link = document.createElement("a");
      link.download = "research-timeline-gantt.png";
      link.href = canvas.toDataURL();
      link.click();
    }
  };

  const handleUpdateMilestoneDates = (id: string, startDate: string, endDate: string, status: "not_started" | "in_progress" | "completed") => {
    const updated = timeline.map(m => {
      if (m.id === id) {
        return { ...m, startDate, endDate, status };
      }
      return m;
    });
    setTimeline(updated);
    if (selectedProjectId) {
      localStorage.setItem(`quanticle_timeline_${selectedProjectId}`, JSON.stringify(updated));
    }
    setEditingMilestone(null);
  };

  // Render a clean helpful empty state when projects is empty
  if (projects.length === 0) {
    return (
      <div className="bg-[#071420] border-2 border-[#1A3347] rounded-2xl p-10 text-center max-w-xl mx-auto space-y-6">
        <div className="w-16 h-16 rounded-full bg-nt-primary/10 flex items-center justify-center mx-auto border border-nt-primary/30">
          <Milestone className="w-8 h-8 text-nt-primary" />
        </div>
        <div className="space-y-2">
          <h3 className="text-lg font-black font-display text-white uppercase tracking-tight">No Active Research Project</h3>
          <p className="text-xs text-[#7BA3B8] leading-relaxed max-w-md mx-auto">
            Before generating a personalized academic timeline, you must register a project trace directory to bind your scientific milestones.
          </p>
        </div>
        <button
          onClick={() => onSelectTab("projects")}
          className="px-5 py-2.5 bg-nt-primary hover:bg-nt-primary/95 text-[#020B12] font-mono font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
        >
          Initialize First Project Board
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-left">
      {/* Overview Block */}
      <div className="p-6 bg-slate-900/50 border border-slate-800 rounded-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Milestone className="w-5 h-5 text-teal-400" />
            My Research Timeline
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Generate and manage custom academic step-by-step pathways mapped to your local experimental configurations.
          </p>
        </div>

        <div className="flex items-center gap-4">
          {timeline.length > 0 && (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <span className="text-[10px] uppercase font-mono font-bold text-slate-500">Timeline Completion</span>
                <div className="text-xl font-black text-teal-400 font-mono leading-none">{progressPercentage}%</div>
              </div>
              <div className="w-20 bg-slate-800 h-2 rounded-full overflow-hidden border border-slate-700">
                <div className="bg-teal-400 h-full transition-all duration-500" style={{ width: `${progressPercentage}%` }} />
              </div>
            </div>
          )}
          
          {timeline.length > 0 && (
            <div className="flex bg-slate-800 rounded-lg p-1">
              <button
                onClick={() => setViewMode("timeline")}
                className={`px-3 py-1.5 text-xs font-mono font-bold uppercase rounded transition-all ${
                  viewMode === "timeline" ? "bg-teal-500 text-slate-950" : "text-slate-400 hover:text-white"
                }`}
              >
                Timeline
              </button>
              <button
                onClick={() => setViewMode("gantt")}
                className={`px-3 py-1.5 text-xs font-mono font-bold uppercase rounded transition-all ${
                  viewMode === "gantt" ? "bg-teal-500 text-slate-950" : "text-slate-400 hover:text-white"
                }`}
              >
                Gantt
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in">
        {/* Planner controls block */}
        <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <span className="text-[9px] uppercase font-bold text-teal-400 font-mono tracking-wider block border-b border-slate-800 pb-1.5">Configure Roadmap Variables</span>
          
          <div className="space-y-3 text-xs">
            <div>
              <label className="text-[10px] text-slate-500 uppercase font-bold">Select Bound Project</label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 mt-1 focus:border-teal-500 focus:outline-none"
              >
                {projects.map(p => (
                  <option key={p.id} value={p.id} className="bg-slate-950 text-slate-200">{p.title}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] text-slate-500 uppercase font-bold">Experience Level</label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 mt-1 focus:border-teal-500 focus:outline-none"
              >
                <option value="high_school" className="bg-slate-950">High School Student</option>
                <option value="undergraduate" className="bg-slate-950">Undergraduate Researcher</option>
                <option value="graduate" className="bg-slate-950">Graduate Researcher</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] text-slate-500 uppercase font-bold">Target Completion Date</label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 mt-1 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            onClick={handleGenerateTimeline}
            disabled={loading}
            className="w-full py-2 bg-teal-500 hover:bg-teal-400 disabled:bg-teal-500/30 text-slate-950 font-bold rounded text-xs cursor-pointer transition-colors flex items-center justify-center gap-1.5 uppercase font-mono tracking-wider"
          >
            {loading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Synthesizing Planner...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Generate Timeline
              </>
            )}
          </button>

          {error && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] rounded-lg leading-relaxed flex gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-400 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Milestone Display block */}
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="text-[9px] uppercase font-bold text-teal-400 font-mono tracking-wider block">
              {viewMode === "timeline" ? "Bound Timeline Pathway" : "Gantt Chart View"}
            </span>
            {activeProject && (
              <span className="text-[10px] font-mono text-slate-500 truncate max-w-xs">{activeProject.title}</span>
            )}
          </div>

          {viewMode === "timeline" ? (
            <>
              {timeline.length > 0 ? (
                <div className="relative border-l border-slate-800/80 ml-3.5 pl-5 py-2 space-y-6">
                  {timeline.map((m, idx) => {
                    const isCurrentTab = activeTab === m.tool_id;
                    return (
                      <div key={m.id} className="relative group">
                        {/* Circle Node */}
                        <button
                          onClick={() => handleToggleCompleted(m.id)}
                          className={`absolute -left-[30px] top-1 w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition-all border ${
                            m.completed
                              ? "bg-teal-500 border-teal-400 text-slate-950"
                              : "bg-slate-950 border-slate-800 hover:border-teal-500/50 text-transparent"
                          }`}
                        >
                          <CheckSquare className="w-3.5 h-3.5 font-bold" />
                        </button>

                        <div className="space-y-1">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-[10px] font-mono font-bold text-teal-400 uppercase tracking-widest">{m.weeks}</span>
                            <h4 className={`text-sm font-bold font-display uppercase tracking-tight transition-all ${m.completed ? "text-slate-500 line-through" : "text-white"}`}>
                              {m.title}
                            </h4>
                          </div>
                          <p className="text-[11px] text-slate-400 leading-relaxed font-sans font-light max-w-2xl">{m.description}</p>
                          
                          <div className="pt-1">
                            <button
                              onClick={() => onSelectTab(m.tool_id)}
                              className="inline-flex items-center gap-1.5 text-[9px] font-mono font-bold uppercase tracking-wider text-teal-400 hover:text-teal-300 bg-slate-950/40 hover:bg-slate-950 px-2 py-1 border border-slate-800 rounded cursor-pointer transition-all"
                            >
                              Launch Bound Tool: <span className="text-white">{m.tool_id}</span>
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-12 text-center text-slate-500 text-xs space-y-3 font-mono">
                  <Compass className="w-8 h-8 text-slate-600 mx-auto" />
                  <div>No personalized milestone path generated yet. Fill out the roadmap configurations on the left to initialize.</div>
                </div>
              )}
            </>
          ) : (
            <>
              {timeline.length > 0 ? (
                <div ref={ganttRef} className="space-y-4">
                  <div className="flex justify-end">
                    <button
                      onClick={handleExportGantt}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono font-bold uppercase rounded flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" /> Export PNG
                    </button>
                  </div>
                  
                  <div className="bg-slate-950 rounded-lg p-4" style={{ minHeight: "400px" }}>
                    <ResponsiveContainer width="100%" height={350}>
                      <BarChart
                        data={ganttData}
                        layout="horizontal"
                        margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                        <XAxis 
                          type="number" 
                          dataKey="end" 
                          stroke="#7BA3B8"
                          fontSize={10}
                          tickFormatter={(value) => `Week ${value}`}
                        />
                        <YAxis 
                          type="category" 
                          dataKey="name" 
                          stroke="#7BA3B8"
                          fontSize={10}
                          width={120}
                          tickFormatter={(value) => value.length > 20 ? value.substring(0, 20) + "..." : value}
                        />
                        <Tooltip
                          contentStyle={{ backgroundColor: "#0A1628", border: "1px solid #1A3347", borderRadius: "8px" }}
                          itemStyle={{ color: "#E2E8F0" }}
                          formatter={(value: any, name: string) => {
                            if (name === "duration") return [`${value} weeks`, "Duration"];
                            return [value, name];
                          }}
                        />
                        <ReferenceLine x={Math.floor((new Date().getTime() - new Date(new Date().getFullYear(), 0, 1).getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1} stroke="#EF4444" strokeWidth={2} label="Today" />
                        <Bar dataKey="duration" barSize={20}>
                          {ganttData.map((entry, index) => (
                            <Cell 
                              key={`cell-${index}`} 
                              fill={entry.status === "completed" ? "#00C2A8" : entry.status === "in_progress" ? "#F59E0B" : "#64748B"}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Legend */}
                  <div className="flex items-center gap-4 text-xs font-mono">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded bg-teal-500" />
                      <span className="text-slate-400">Completed</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded bg-amber-500" />
                      <span className="text-slate-400">In Progress</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded bg-slate-500" />
                      <span className="text-slate-400">Not Started</span>
                    </div>
                  </div>

                  {/* Inline edit panel */}
                  {editingMilestone && (
                    <div className="bg-slate-800 border border-slate-700 rounded-lg p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-white">Edit Milestone</h4>
                        <button onClick={() => setEditingMilestone(null)} className="text-slate-400 hover:text-white">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] text-slate-500 uppercase font-bold">Start Week</label>
                          <input
                            type="number"
                            defaultValue={ganttData.find(d => d.id === editingMilestone)?.start}
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-white mt-1"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500 uppercase font-bold">End Week</label>
                          <input
                            type="number"
                            defaultValue={ganttData.find(d => d.id === editingMilestone)?.end}
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-white mt-1"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500 uppercase font-bold">Status</label>
                        <select className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-white mt-1">
                          <option value="not_started">Not Started</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>
                      <button className="w-full py-2 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs rounded">
                        Save Changes
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-12 text-center text-slate-500 text-xs space-y-3 font-mono">
                  <Compass className="w-8 h-8 text-slate-600 mx-auto" />
                  <div>Generate a timeline first to view the Gantt chart.</div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
