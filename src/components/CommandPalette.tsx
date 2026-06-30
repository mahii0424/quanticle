import React, { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "../contexts/AuthContext";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { Search, X, FolderGit, BookOpen, FlaskConical, ListPlus, Brain, ChevronRight, Loader2, Home } from "lucide-react";
import { Project, ExperimentLog, Paper } from "../types";

interface SearchResult {
  id: string;
  type: "project" | "paper" | "log" | "protocol" | "memory";
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  action: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (tab: string, itemId?: string) => void;
}

export default function CommandPalette({ isOpen, onClose, onNavigate }: CommandPaletteProps) {
  const { accessToken } = useAuth();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [logs, setLogs] = useState<ExperimentLog[]>([]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  // Fetch data when opened
  useEffect(() => {
    if (isOpen && accessToken) {
      fetchData();
    }
  }, [isOpen, accessToken]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [projRes, papersRes] = await Promise.all([
        fetchWithErrorHandling<Project[]>("/api/projects", undefined, accessToken),
        fetchWithErrorHandling<Paper[]>("/api/papers", undefined, accessToken)
      ]);

      if (projRes.success) {
        setProjects(projRes.data);
        // Fetch logs for first project
        if (projRes.data.length > 0) {
          const logsRes = await fetchWithErrorHandling<ExperimentLog[]>(
            `/api/projects/${projRes.data[0].id}/logs`,
            undefined,
            accessToken
          );
          if (logsRes.success) {
            setLogs(logsRes.data);
          }
        }
      }

      if (papersRes.success) {
        setPapers(papersRes.data);
      }
    } catch (err) {
      console.error("Failed to fetch search data:", err);
    } finally {
      setLoading(false);
    }
  };

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (query.trim()) {
        performSearch(query);
      } else {
        setResults([]);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query, projects, papers, logs]);

  const QUICK_ACTIONS = [
    { id: 'action-helix', type: 'action', title: 'Ask Helix a question', subtitle: 'Open AI research assistant', action: () => { onClose(); window.dispatchEvent(new CustomEvent('helix-prefill', { detail: { question: '' } })); } },
    { id: 'action-research', type: 'action', title: 'Run deep research on...', subtitle: 'Start a literature review', action: () => { onNavigate('literature_review'); onClose(); } },
    { id: 'action-protocol', type: 'action', title: 'Generate protocol for...', subtitle: 'Create a new lab procedure', action: () => { onNavigate('protocols'); onClose(); } },
    { id: 'action-log', type: 'action', title: 'Add experiment log', subtitle: 'Record today results', action: () => { onNavigate('projects'); onClose(); } },
    { id: 'action-meta', type: 'action', title: 'Run meta-analysis', subtitle: 'Combine study results', action: () => { onNavigate('meta'); onClose(); } },
    { id: 'action-paper', type: 'action', title: 'Add a paper', subtitle: 'Import via DOI or PDF', action: () => { onNavigate('papers'); onClose(); } },
    { id: 'action-synthesis', type: 'action', title: 'Find research gaps', subtitle: 'Synthesize your papers', action: () => { onNavigate('synthesis'); onClose(); } },
    { id: 'action-manuscript', type: 'action', title: 'Draft a manuscript', subtitle: 'Generate paper from logs', action: () => { onNavigate('manuscript'); onClose(); } },
    { id: 'action-export', type: 'action', title: 'Export research data', subtitle: 'Download manuscripts, protocols, papers', action: () => { onNavigate('export'); onClose(); } },
    { id: 'action-achievements', type: 'action', title: 'View achievements', subtitle: 'Track your badges and XP', action: () => { onNavigate('achievements'); onClose(); } },
  ];
  const [apiResults, setApiResults] = useState<any[]>([]);
  const [apiSearchLoading, setApiSearchLoading] = useState(false);

  const performSearch = (searchQuery: string) => {
    const q = searchQuery.toLowerCase();
    const searchResults: SearchResult[] = [];

    // Call the API for live search
    const fetchApiResults = async () => {
      setApiSearchLoading(true);
      try {
        const resp = await fetch('/api/search?q=' + encodeURIComponent(searchQuery), {
          headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
        });
        const data = await resp.json();
        setApiResults(data.results || []);
      } catch { setApiResults([]); }
      setApiSearchLoading(false);
    };
    fetchApiResults();

    // Search projects
    projects.forEach(p => {
      if (p.title.toLowerCase().includes(q) || (p.description && p.description.toLowerCase().includes(q))) {
        searchResults.push({
          id: p.id,
          type: "project",
          title: p.title,
          subtitle: p.description,
          icon: <FolderGit className="w-4 h-4" />,
          action: () => {
            onNavigate("projects");
            onClose();
          }
        });
      }
    });

    // Search papers
    papers.forEach(p => {
      if (p.title.toLowerCase().includes(q) || (p.authors && p.authors.toLowerCase().includes(q)) || (p.abstract && p.abstract.toLowerCase().includes(q))) {
        searchResults.push({
          id: p.id,
          type: "paper",
          title: p.title,
          subtitle: p.authors,
          icon: <BookOpen className="w-4 h-4" />,
          action: () => {
            onNavigate("papers", p.id);
            onClose();
          }
        });
      }
    });

    // Search logs
    logs.forEach(l => {
      if (l.hypothesis.toLowerCase().includes(q) || l.result.toLowerCase().includes(q)) {
        searchResults.push({
          id: l.id,
          type: "log",
          title: l.hypothesis.substring(0, 50) + (l.hypothesis.length > 50 ? "..." : ""),
          subtitle: l.result.substring(0, 50) + (l.result.length > 50 ? "..." : ""),
          icon: <FlaskConical className="w-4 h-4" />,
          action: () => {
            onNavigate("projects");
            onClose();
          }
        });
      }
    });

    // Combine client-side results with API results
    const apiSearchResults: SearchResult[] = apiResults.map((r: any) => ({
      id: r.id,
      type: r.type,
      title: r.title,
      subtitle: r.subtitle,
      icon: r.type === 'paper' ? <BookOpen className="w-4 h-4" /> : <FlaskConical className="w-4 h-4" />,
      action: () => {
        onNavigate(r.type === 'paper' ? 'papers' : 'projects');
        onClose();
      },
    }));
    // Combine client-side results with API results
    const filteredApiResults = apiSearchResults.slice(0, 5);
    setResults([...filteredApiResults, ...searchResults]);
    setSelectedIndex(0);
  };

  // Keyboard navigation
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + results.length) % results.length);
    } else if (e.key === "Enter" && results.length > 0) {
      e.preventDefault();
      results[selectedIndex].action();
    } else if (e.key === "Escape") {
      onClose();
    }
  }, [results, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      
      {/* Modal */}
      <div className="relative w-full max-w-2xl bg-[#0A1628] border border-[#1A3347] rounded-2xl shadow-2xl overflow-hidden">
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-4 border-b border-[#1A3347]">
          <Search className="w-5 h-5 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search projects, papers, logs..."
            className="flex-1 bg-transparent text-white placeholder-slate-500 focus:outline-none text-sm"
          />
          <kbd className="px-2 py-1 bg-[#1A3347] text-slate-400 text-xs rounded font-mono">ESC</kbd>
        </div>

        {/* Results */}
        <div className="max-h-96 overflow-y-auto">
          {loading || apiSearchLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 text-teal-500 animate-spin" />
            </div>
          ) : query.trim() === "" ? (
            <div className="py-2">
              <div className="px-4 py-2 text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest">Quick Actions</div>
              {QUICK_ACTIONS.map((action, i) => (
                <button key={action.id} onClick={action.action}
                  className={'w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ' + (i === selectedIndex ? 'bg-teal-500/10' : 'hover:bg-[#1A3347]/50')}>
                  <div className="p-2 bg-teal-500/10 rounded-lg text-teal-400">
                    <Brain className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium truncate">{action.title}</p>
                    {action.subtitle && <p className="text-slate-400 text-xs truncate">{action.subtitle}</p>}
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 flex-shrink-0" />
                </button>
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-slate-400 text-sm">No results for &quot;{query}&quot;</p>
              <p className="text-slate-500 text-xs mt-2">Try a broader search term</p>
            </div>
          ) : (
            <div className="py-2">
              {results.map((result, index) => (
                <button
                  key={result.id}
                  onClick={result.action}
                  className={'w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ' + (index === selectedIndex ? 'bg-teal-500/10' : 'hover:bg-[#1A3347]/50')}>
                  <div className="p-2 bg-teal-500/10 rounded-lg text-teal-400">
                    {result.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium truncate">{result.title}</p>
                    {result.subtitle && (
                      <p className="text-slate-400 text-xs truncate">{result.subtitle}</p>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 flex-shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>{/* Footer */}
        <div className="px-4 py-2 border-t border-[#1A3347] flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-[#1A3347] rounded font-mono">↑↓</kbd> Navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-[#1A3347] rounded font-mono">↵</kbd> Select
            </span>
          </div>
          <span className="font-mono">QUANTICLE SEARCH</span>
        </div>
      </div>
    </div>
  );
}
