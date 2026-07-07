import React, { useState } from "react";
import {
  Sparkles, TrendingUp, ListPlus, Search, FlaskConical,
  BookOpen, FileText, Target, ArrowRight, Lightbulb
} from "lucide-react";

interface Recommendation {
  id: string;
  icon: React.ReactNode;
  title: string;
  desc: string;
  action: () => void;
  priority: number; // higher = show first
}

interface CrossToolRecommendationsProps {
  papersCount: number;
  logsCount: number;
  protocolsCount: number;
  projectsCount: number;
  hypothesesCount: number;
  onNavigate: (tab: string) => void;
}

export default function CrossToolRecommendations({
  papersCount,
  logsCount,
  protocolsCount,
  projectsCount,
  hypothesesCount,
  onNavigate,
}: CrossToolRecommendationsProps) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const recommendations: Recommendation[] = [];

  // After adding papers
  if (papersCount >= 3 && protocolsCount === 0) {
    recommendations.push({
      id: "protocol-from-papers",
      icon: <ListPlus className="w-4 h-4 text-amber-400" />,
      title: "Generate a protocol",
      desc: `You have ${papersCount} papers. Create a protocol based on their methodologies.`,
      action: () => onNavigate("protocols"),
      priority: 80,
    });
  }

  if (papersCount >= 2 && logsCount === 0) {
    recommendations.push({
      id: "log-from-papers",
      icon: <FileText className="w-4 h-4 text-purple-400" />,
      title: "Log an experiment",
      desc: "Start recording experiment results to connect your papers to real data.",
      action: () => onNavigate("projects"),
      priority: 70,
    });
  }

  if (papersCount >= 3 && hypothesesCount === 0) {
    recommendations.push({
      id: "hypothesis-from-papers",
      icon: <Target className="w-4 h-4 text-emerald-400" />,
      title: "Create a hypothesis",
      desc: "Track whether your papers support or contradict your research hypothesis.",
      action: () => onNavigate("hypothesis"),
      priority: 60,
    });
  }

  // After adding logs
  if (logsCount >= 3 && papersCount >= 2) {
    recommendations.push({
      id: "synthesis-from-logs",
      icon: <TrendingUp className="w-4 h-4 text-[#8b5cf6]" />,
      title: "Run meta-analysis",
      desc: `You have ${logsCount} logs and ${papersCount} papers. Run a synthesis to find patterns.`,
      action: () => onNavigate("meta"),
      priority: 90,
    });
  }

  if (logsCount >= 2 && protocolsCount === 0) {
    recommendations.push({
      id: "protocol-from-logs",
      icon: <FlaskConical className="w-4 h-4 text-cyan-400" />,
      title: "Write a protocol",
      desc: "Formalize your experimental procedure into a structured protocol.",
      action: () => onNavigate("protocols"),
      priority: 50,
    });
  }

  // After adding protocols
  if (protocolsCount >= 1 && papersCount === 0) {
    recommendations.push({
      id: "papers-from-protocol",
      icon: <BookOpen className="w-4 h-4 text-blue-400" />,
      title: "Add supporting papers",
      desc: "Find papers that support or contextualize your protocol's methodology.",
      action: () => onNavigate("papers"),
      priority: 40,
    });
  }

  // General recommendations
  if (papersCount >= 5 && logsCount >= 3) {
    recommendations.push({
      id: "manuscript-from-data",
      icon: <Sparkles className="w-4 h-4 text-amber-400" />,
      title: "Generate a manuscript",
      desc: "You have enough data to draft a publication-ready manuscript.",
      action: () => onNavigate("manuscript"),
      priority: 100,
    });
  }

  if (hypothesesCount >= 1 && logsCount >= 2) {
    recommendations.push({
      id: "autopilot-from-hypothesis",
      icon: <Lightbulb className="w-4 h-4 text-purple-400" />,
      title: "Run Research Autopilot",
      desc: "Let AI synthesize your logs and papers to evaluate your hypothesis evidence.",
      action: () => onNavigate("home"),
      priority: 75,
    });
  }

  // Empty state
  if (recommendations.length === 0 && papersCount === 0 && logsCount === 0) {
    recommendations.push({
      id: "start-with-paper",
      icon: <Search className="w-4 h-4 text-[#8b5cf6]" />,
      title: "Add your first paper",
      desc: "Start your research journey by adding a scientific paper to your library.",
      action: () => onNavigate("papers"),
      priority: 10,
    });
  }

  // Sort by priority
  recommendations.sort((a, b) => b.priority - a.priority);

  // Filter dismissed recommendations
  const visibleRecs = recommendations.filter(r => !dismissed.includes(r.id));

  // Show top 3
  const topRecs = visibleRecs.slice(0, 3);

  if (topRecs.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-[12px] font-mono font-bold tracking-widest text-[#8b5cf6]">
        <Sparkles className="w-3 h-3" />
        Suggested Next Actions
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {topRecs.map((rec) => (
          <div
            key={rec.id}
            onClick={rec.action}
            className="flex items-start gap-2.5 p-3 bg-[#322154] hover:bg-[#322154] border border-[#322154] hover:border-[#8b5cf6]/30 text-left transition-all cursor-pointer group"
          >
            <div className="mt-0.5 shrink-0">{rec.icon}</div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold text-white group-hover:text-[#8b5cf6] transition-colors leading-tight">
                {rec.title}
              </p>
              <p className="text-[12px] text-[#8b5cf6] mt-0.5 leading-relaxed line-clamp-2">{rec.desc}</p>
            </div>
            <div className="flex flex-col items-center gap-1">
              <ArrowRight className="w-3 h-3 text-[rgba(196,181,253,0.5)] group-hover:text-[#8b5cf6] shrink-0 mt-1 transition-colors" />
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  setDismissed(prev => [...prev, rec.id]);
                }}
                className="text-[10px] text-[rgba(196,181,253,0.5)] hover:text-red-400 font-mono opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer select-none"
                title="Dismiss this suggestion"
              >
                
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
