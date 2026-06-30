'use client';

import { useState, useMemo, useCallback } from 'react';
import {
  Search, Loader2, X, Plus, Trash2, ChevronDown, ChevronUp,
  Brain, Target, FlaskConical, TrendingUp, AlertTriangle, Lightbulb,
  BarChart3, CheckSquare, Square, Download, BookOpen, ExternalLink,
  ArrowUpDown, Calendar, Clock, BarChart as BarChartIcon, Filter,
  Layers, Sparkles, Library, Eye, EyeOff
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import Papa from 'papaparse';
import type { Paper, PaperSummary } from '@/types/database';

type SortKey = 'addedAt' | 'year' | 'title';
type SortDir = 'asc' | 'desc';
type TabId = 'library' | 'compare' | 'stats';

const INITIAL_TIME = 1718800000000;

interface LocalPaper extends Paper {
  addedAt: number;
}

const SUMMARY_SECTIONS: { key: keyof PaperSummary; label: string; icon: typeof Brain; color: string; bg: string; border: string }[] = [
  { key: 'background', label: 'Background', icon: BookOpen, color: 'text-cyan-400', bg: 'bg-cyan-500/5', border: 'border-cyan-500/20' },
  { key: 'objectives', label: 'Objectives', icon: Target, color: 'text-emerald-400', bg: 'bg-emerald-500/5', border: 'border-emerald-500/20' },
  { key: 'methods', label: 'Methods', icon: FlaskConical, color: 'text-violet-400', bg: 'bg-violet-500/5', border: 'border-violet-500/20' },
  { key: 'key_results', label: 'Key Results', icon: TrendingUp, color: 'text-amber-400', bg: 'bg-amber-500/5', border: 'border-amber-500/20' },
  { key: 'limitations', label: 'Limitations', icon: AlertTriangle, color: 'text-rose-400', bg: 'bg-rose-500/5', border: 'border-rose-500/20' },
  { key: 'conclusions', label: 'Conclusions', icon: Lightbulb, color: 'text-teal-400', bg: 'bg-teal-500/5', border: 'border-teal-500/20' },
];

const CHART_COLORS = ['#10b981', '#06b6d4', '#8b5cf6', '#f59e0b', '#ef4444'];


function StatCard({ label, value, icon: Icon, accent }: { label: string; value: string | number; icon: typeof Brain; accent: string }) {
  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-5 hover:border-zinc-700 transition-colors">
      <div className="flex items-center gap-3 mb-3">
        <div className={`p-2 rounded-lg ${accent}`}>
          <Icon size={18} />
        </div>
        <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-2xl font-bold text-white">{value}</p>
    </div>
  );
}

export default function PapersPage() {
  const [papers, setPapers] = useState<LocalPaper[]>([
    {
      id: '1', user_id: '', project_id: '', pdf_path: '',
      title: 'CRISPR-Cas9 Gene Editing in Human T Cells',
      authors: 'Smith J, Lee K, Patel R, et al.',
      doi: '10.1038/s41586-024-00001-1', year: 2024, journal: 'Nature',
      abstract: 'We demonstrate efficient CRISPR-Cas9 editing of human T cells with improved specificity and reduced off-target effects. Our approach uses a novel guide RNA design strategy that enhances precision while maintaining high editing efficiency across multiple genomic loci.',
      summary_json: null, addedAt: 1718800000000,
    },
    {
      id: '2', user_id: '', project_id: '', pdf_path: '',
      title: 'Machine Learning Approaches for Drug Discovery',
      authors: 'Jones A, Wang M, et al.',
      doi: '10.1126/science.abx1234', year: 2023, journal: 'Science',
      abstract: 'Novel machine learning approaches for target identification and lead optimization in drug discovery pipelines. We present a multi-modal deep learning framework that integrates chemical, genomic, and clinical data to accelerate the drug development process.',
      summary_json: null, addedAt: 1718713600000,
    },
  ]);
  const [doiInput, setDoiInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [summarizing, setSummarizing] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('addedAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [expandedPaper, setExpandedPaper] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<TabId>('library');
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [showStatsCharts, setShowStatsCharts] = useState(true);

  const filteredPapers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    let result = papers;
    if (q) {
      result = result.filter(p =>
        p.title.toLowerCase().includes(q) ||
        p.authors.toLowerCase().includes(q) ||
        p.year.toString().includes(q) ||
        p.journal.toLowerCase().includes(q) ||
        p.doi.toLowerCase().includes(q)
      );
    }
    return [...result].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'title') cmp = a.title.localeCompare(b.title);
      else if (sortKey === 'year') cmp = a.year - b.year;
      else cmp = a.addedAt - b.addedAt;
      return sortDir === 'desc' ? -cmp : cmp;
    });
  }, [papers, searchQuery, sortKey, sortDir]);

  const stats = useMemo(() => {
    const total = papers.length;
    const withSummary = papers.filter(p => p.summary_json !== null).length;
    const summaryRate = total > 0 ? Math.round((withSummary / total) * 100) : 0;

    const yearMap: Record<number, number> = {};
    papers.forEach(p => { if (p.year > 0) yearMap[p.year] = (yearMap[p.year] || 0) + 1; });
    const byYear = Object.entries(yearMap)
      .map(([year, count]) => ({ year: Number(year), count }))
      .sort((a, b) => a.year - b.year);

    const journalMap: Record<string, number> = {};
    papers.forEach(p => { if (p.journal) journalMap[p.journal] = (journalMap[p.journal] || 0) + 1; });
    const byJournal = Object.entries(journalMap)
      .map(([journal, count]) => ({ journal, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const recentAdditions = [...papers]
      .sort((a, b) => b.addedAt - a.addedAt)
      .slice(0, 10)
      .map(p => {
        const age = INITIAL_TIME - p.addedAt;
        const ageStr = age < 3600000
          ? `${Math.max(1, Math.round(age / 60000))}m ago`
          : age < 86400000
            ? `${Math.round(age / 3600000)}h ago`
            : `${Math.round(age / 86400000)}d ago`;
        return { title: p.title.length > 30 ? p.title.slice(0, 30) + '...' : p.title, ageStr };
      });

    return { total, withSummary, summaryRate, byYear, byJournal, recentAdditions };
  }, [papers]);

  const handleDoiLookup = useCallback(async () => {
    if (!doiInput.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doiInput.trim())}`);
      if (!res.ok) throw new Error(`Crossref API returned ${res.status}`);
      const data = await res.json();
      const work = data.message;
      const newPaper: LocalPaper = {
        id: crypto.randomUUID?.() || Date.now().toString(),
        user_id: '',
        project_id: '',
        pdf_path: '',
        title: work.title?.[0] || 'Unknown Title',
        authors: work.author?.map((a: { given?: string; family?: string }) => `${a.given || ''} ${a.family || ''}`.trim()).join(', ') || 'Unknown Authors',
        doi: doiInput.trim(),
        year: work.published?.['date-parts']?.[0]?.[0] || work['published-print']?.['date-parts']?.[0]?.[0] || work['published-online']?.['date-parts']?.[0]?.[0] || 0,
        journal: work['container-title']?.[0] || '',
        abstract: work.abstract?.replace(/<[^>]*>/g, '') || '',
        summary_json: null,
        addedAt: Date.now(),
      };
      if (papers.some(p => p.doi === newPaper.doi)) {
        return;
      }
      setPapers(prev => [newPaper, ...prev]);
      setDoiInput('');
    } catch (err) {
      console.error('DOI lookup failed:', err);
    } finally {
      setLoading(false);
    }
  }, [doiInput, papers]);

  const handleSummarize = useCallback(async (paperId: string) => {
    setSummarizing(paperId);
    try {
      const paper = papers.find(p => p.id === paperId);
      if (!paper) return;
      const res = await fetch('/api/ai/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doi: paper.doi, paper_id: paperId }),
      });
      if (res.ok) {
        const summary: PaperSummary = await res.json();
        setPapers(prev => prev.map(p => p.id === paperId ? { ...p, summary_json: summary } : p));
      }
    } catch (err) {
      console.error('Summarization failed:', err);
    } finally {
      setSummarizing(null);
    }
  }, [papers]);

  const handleBatchSummarize = useCallback(async () => {
    const toSummarize = papers.filter(p => selectedIds.has(p.id) && !p.summary_json);
    if (toSummarize.length === 0) return;
    setBatchProgress({ current: 0, total: toSummarize.length });
    for (let i = 0; i < toSummarize.length; i++) {
      setBatchProgress({ current: i + 1, total: toSummarize.length });
      await handleSummarize(toSummarize[i].id);
    }
    setBatchProgress(null);
  }, [papers, selectedIds, handleSummarize]);

  const handleDelete = useCallback((id: string) => {
    setPapers(prev => prev.filter(p => p.id !== id));
    setSelectedIds(prev => { const next = new Set(prev); next.delete(id); return next; });
    if (expandedPaper === id) setExpandedPaper(null);
  }, [expandedPaper]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    if (selectedIds.size === filteredPapers.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredPapers.map(p => p.id)));
    }
  }, [filteredPapers, selectedIds]);

  const handleExportComparisonCsv = useCallback(() => {
    const selected = papers.filter(p => selectedIds.has(p.id));
    if (selected.length === 0) return;
    const rows = SUMMARY_SECTIONS.map(section => {
      const row: Record<string, string> = { Section: section.label };
      selected.forEach(p => {
        row[p.title.length > 40 ? p.title.slice(0, 40) + '...' : p.title] = p.summary_json?.[section.key] || 'No summary';
      });
      return row;
    });
    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'paper_comparison.csv';
    a.click();
    URL.revokeObjectURL(url);
  }, [papers, selectedIds]);

  const handleExportSummariesJson = useCallback(() => {
    const data = papers.filter(p => p.summary_json).map(p => ({
      title: p.title, doi: p.doi, year: p.year, journal: p.journal, summary: p.summary_json,
    }));
    if (data.length === 0) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'paper_summaries.json';
    a.click();
    URL.revokeObjectURL(url);
  }, [papers]);

  const tabs: { id: TabId; label: string; icon: typeof Library }[] = [
    { id: 'library', label: 'Library', icon: Library },
    { id: 'compare', label: 'Compare', icon: Layers },
    { id: 'stats', label: 'Statistics', icon: BarChart3 },
  ];

  const cycleSort = useCallback((key: SortKey) => {
    if (sortKey === key) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }, [sortKey]);

  const selectedPapers = useMemo(() => papers.filter(p => selectedIds.has(p.id)), [papers, selectedIds]);
  const hasSelection = selectedIds.size > 0;
  const selectionHasUnsummarized = selectedPapers.some(p => !p.summary_json);

  return (
    <div className="max-w-6xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2">Paper Management</h1>
        <p className="text-zinc-400">DOI lookup, AI summarization, comparison matrix, and analytics.</p>
      </div>

      <div className="flex items-center gap-1 mb-6 bg-zinc-900/50 border border-zinc-800 rounded-xl p-1 w-fit">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === tab.id
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
            }`}
          >
            <tab.icon size={16} />
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'library' && (
        <>
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 mb-6">
            <div className="flex gap-3">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={doiInput}
                  onChange={(e) => setDoiInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleDoiLookup()}
                  placeholder="Enter DOI (e.g., 10.1038/s41586-024-00001-1)"
                  className="w-full pl-11 pr-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50 transition-colors"
                />
              </div>
              <button
                onClick={handleDoiLookup}
                disabled={loading}
                className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-zinc-950 font-semibold rounded-xl transition-colors flex items-center gap-2"
              >
                {loading ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />}
                Add Paper
              </button>
            </div>
          </div>

          <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4 mb-6">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search papers..."
                  className="w-full pl-9 pr-4 py-2 bg-zinc-800/80 border border-zinc-700/50 rounded-lg text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50 transition-colors"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <Filter size={14} className="text-zinc-500" />
                {([['addedAt', Calendar, 'Date Added'], ['year', Clock, 'Year'], ['title', ArrowUpDown, 'Title']] as const).map(([key, Icon, label]) => (
                  <button
                    key={key}
                    onClick={() => cycleSort(key)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      sortKey === key ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-800/80 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Icon size={12} />
                    {label}
                    {sortKey === key && (sortDir === 'desc' ? <ChevronDown size={10} /> : <ChevronUp size={10} />)}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  onClick={toggleSelectAll}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800/80 text-zinc-400 hover:text-zinc-200 transition-colors"
                >
                  {selectedIds.size === filteredPapers.length && filteredPapers.length > 0 ? <CheckSquare size={12} /> : <Square size={12} />}
                  {selectedIds.size === filteredPapers.length && filteredPapers.length > 0 ? 'Deselect All' : 'Select All'}
                </button>
                {hasSelection && (
                  <>
                    <button
                      onClick={handleBatchSummarize}
                      disabled={!selectionHasUnsummarized || batchProgress !== null}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      {batchProgress ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                      {batchProgress ? `${batchProgress.current}/${batchProgress.total}` : `Summarize (${selectedPapers.filter(p => !p.summary_json).length})`}
                    </button>
                    <button
                      onClick={handleExportSummariesJson}
                      disabled={!papers.some(p => p.summary_json)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800/80 text-zinc-400 hover:text-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <Download size={12} />
                      Export JSON
                    </button>
                    <button
                      onClick={() => setActiveTab('compare')}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 transition-colors"
                    >
                      <Layers size={12} />
                      Compare ({selectedIds.size})
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3 mt-3 pt-3 border-t border-zinc-800/50">
              <span className="text-xs text-zinc-500">
                {filteredPapers.length} paper{filteredPapers.length !== 1 ? 's' : ''}
                {searchQuery && ` matching "${searchQuery}"`}
              </span>
              {hasSelection && (
                <span className="text-xs text-emerald-500">{selectedIds.size} selected</span>
              )}
              {batchProgress && (
                <div className="flex items-center gap-2 ml-auto">
                  <div className="w-32 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                      style={{ width: `${(batchProgress.current / batchProgress.total) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-zinc-400">{Math.round((batchProgress.current / batchProgress.total) * 100)}%</span>
                </div>
              )}
            </div>
          </div>

          {filteredPapers.length === 0 ? (
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-16 text-center">
              <BookOpen size={48} className="mx-auto text-zinc-700 mb-4" />
              <h3 className="text-lg font-semibold text-zinc-400 mb-2">
                {papers.length === 0 ? 'No papers yet' : 'No matching papers'}
              </h3>
              <p className="text-sm text-zinc-600 max-w-md mx-auto">
                {papers.length === 0
                  ? 'Add your first paper by entering a DOI above. Papers will be fetched from Crossref and added to your library.'
                  : 'Try adjusting your search query to find what you are looking for.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPapers.map(paper => (
                <div
                  key={paper.id}
                  className={`bg-zinc-900/50 border rounded-2xl transition-all duration-200 ${
                    selectedIds.has(paper.id) ? 'border-emerald-500/30 ring-1 ring-emerald-500/10' : 'border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <div className="p-5">
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => toggleSelect(paper.id)}
                        className="mt-1 text-zinc-500 hover:text-emerald-400 transition-colors flex-shrink-0"
                      >
                        {selectedIds.has(paper.id) ? <CheckSquare size={16} className="text-emerald-400" /> : <Square size={16} />}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3
                              className="text-base font-semibold text-white mb-1 cursor-pointer hover:text-emerald-400 transition-colors truncate"
                              onClick={() => setExpandedPaper(expandedPaper === paper.id ? null : paper.id)}
                            >
                              {paper.title}
                            </h3>
                            <p className="text-sm text-zinc-400 mb-1">{paper.authors}</p>
                            <div className="flex items-center gap-3 text-xs text-zinc-500">
                              {paper.journal && (
                                <span className="flex items-center gap-1">
                                  <BookOpen size={11} />
                                  {paper.journal}
                                </span>
                              )}
                              {paper.year > 0 && (
                                <span className="flex items-center gap-1">
                                  <Calendar size={11} />
                                  {paper.year}
                                </span>
                              )}
                              <a
                                href={`https://doi.org/${paper.doi}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1 font-mono text-zinc-600 hover:text-cyan-400 transition-colors"
                              >
                                {paper.doi}
                                <ExternalLink size={10} />
                              </a>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {paper.summary_json && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 uppercase tracking-wider">
                                Summarized
                              </span>
                            )}
                            <button
                              onClick={() => setExpandedPaper(expandedPaper === paper.id ? null : paper.id)}
                              className="p-2 rounded-lg text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors"
                            >
                              {expandedPaper === paper.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                            </button>
                            <button
                              onClick={() => handleSummarize(paper.id)}
                              disabled={summarizing === paper.id}
                              className="p-2 rounded-lg text-zinc-500 hover:text-cyan-400 hover:bg-cyan-500/10 disabled:opacity-50 transition-colors"
                              title={paper.summary_json ? 'Re-summarize' : 'Summarize with AI'}
                            >
                              {summarizing === paper.id ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                            </button>
                            <button
                              onClick={() => handleDelete(paper.id)}
                              className="p-2 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                              title="Delete paper"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {expandedPaper === paper.id && (
                    <div className="border-t border-zinc-800 p-5 space-y-4 animate-in fade-in">
                      <div>
                        <h4 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">Abstract</h4>
                        <p className="text-sm text-zinc-300 leading-relaxed">
                          {paper.abstract || <span className="text-zinc-600 italic">No abstract available</span>}
                        </p>
                      </div>

                      {paper.summary_json ? (
                        <div>
                          <h4 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                            <Brain size={12} />
                            AI Summary
                          </h4>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {SUMMARY_SECTIONS.map(section => (
                              <div
                                key={section.key}
                                className={`${section.bg} border ${section.border} rounded-xl p-4 transition-all hover:scale-[1.01]`}
                              >
                                <div className={`flex items-center gap-2 mb-2 ${section.color}`}>
                                  <section.icon size={14} />
                                  <span className="text-xs font-bold uppercase tracking-wider">{section.label}</span>
                                </div>
                                <p className="text-sm text-zinc-300 leading-relaxed">
                                  {paper.summary_json![section.key] || <span className="text-zinc-600 italic">Not available</span>}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center py-8 bg-zinc-800/20 rounded-xl border border-dashed border-zinc-700/50">
                          <div className="text-center">
                            {summarizing === paper.id ? (
                              <>
                                <Loader2 size={24} className="animate-spin text-cyan-400 mx-auto mb-2" />
                                <p className="text-sm text-zinc-400">Generating AI summary...</p>
                              </>
                            ) : (
                              <>
                                <Brain size={24} className="text-zinc-600 mx-auto mb-2" />
                                <p className="text-sm text-zinc-500 mb-3">No AI summary yet</p>
                                <button
                                  onClick={() => handleSummarize(paper.id)}
                                  disabled={summarizing === paper.id}
                                  className="px-4 py-2 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-400 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 mx-auto"
                                >
                                  <Sparkles size={14} />
                                  Generate Summary
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === 'compare' && (
        <div>
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 mb-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold text-white">Comparison Matrix</h2>
                <p className="text-sm text-zinc-500 mt-1">
                  {selectedPapers.length > 0
                    ? `Comparing ${selectedPapers.length} paper${selectedPapers.length !== 1 ? 's' : ''}`
                    : 'Select papers from the Library tab to compare them side by side'}
                </p>
              </div>
              {selectedPapers.length > 0 && (
                <button
                  onClick={handleExportComparisonCsv}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 text-sm font-medium rounded-lg transition-colors"
                >
                  <Download size={14} />
                  Export CSV
                </button>
              )}
            </div>
          </div>

          {selectedPapers.length === 0 ? (
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-16 text-center">
              <Layers size={48} className="mx-auto text-zinc-700 mb-4" />
              <h3 className="text-lg font-semibold text-zinc-400 mb-2">No papers selected</h3>
              <p className="text-sm text-zinc-600 max-w-md mx-auto mb-4">
                Go to the Library tab and use the checkboxes to select papers you want to compare.
              </p>
              <button
                onClick={() => setActiveTab('library')}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm font-medium rounded-lg transition-colors"
              >
                Go to Library
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[800px]">
                <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl overflow-hidden">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-zinc-800">
                        <th className="text-left p-4 text-xs font-semibold text-zinc-500 uppercase tracking-wider w-40 bg-zinc-900/80">
                          Section
                        </th>
                        {selectedPapers.map((p, i) => (
                          <th key={p.id} className="text-left p-4 bg-zinc-900/80" style={{ minWidth: '250px' }}>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div
                                  className="w-2 h-2 rounded-full mb-1.5"
                                  style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                                />
                                <p className="text-sm font-semibold text-white truncate">{p.title}</p>
                                <p className="text-xs text-zinc-500 mt-0.5">{p.journal} ({p.year})</p>
                              </div>
                              <button
                                onClick={() => toggleSelect(p.id)}
                                className="text-zinc-600 hover:text-rose-400 transition-colors flex-shrink-0"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {SUMMARY_SECTIONS.map((section, rowIdx) => (
                        <tr
                          key={section.key}
                          className={`border-b border-zinc-800/50 ${rowIdx % 2 === 0 ? 'bg-zinc-900/20' : ''}`}
                        >
                          <td className={`p-4 ${section.bg} border-r border-zinc-800/30`}>
                            <div className={`flex items-center gap-2 ${section.color}`}>
                              <section.icon size={14} />
                              <span className="text-xs font-bold uppercase tracking-wider">{section.label}</span>
                            </div>
                          </td>
                          {selectedPapers.map(p => (
                            <td key={p.id} className="p-4 align-top">
                              {p.summary_json ? (
                                <p className="text-xs text-zinc-300 leading-relaxed">
                                  {p.summary_json[section.key] || <span className="text-zinc-600 italic">N/A</span>}
                                </p>
                              ) : (
                                <div className="flex items-center gap-2 text-zinc-600">
                                  <EyeOff size={12} />
                                  <span className="text-xs italic">No summary</span>
                                </div>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'stats' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Total Papers" value={stats.total} icon={Library} accent="bg-emerald-500/15 text-emerald-400" />
            <StatCard label="Summarized" value={stats.withSummary} icon={Brain} accent="bg-cyan-500/15 text-cyan-400" />
            <StatCard label="Summary Rate" value={`${stats.summaryRate}%`} icon={Sparkles} accent="bg-violet-500/15 text-violet-400" />
            <StatCard label="Journals" value={stats.byJournal.length} icon={BookOpen} accent="bg-amber-500/15 text-amber-400" />
          </div>

          {papers.length === 0 ? (
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-16 text-center">
              <BarChart3 size={48} className="mx-auto text-zinc-700 mb-4" />
              <h3 className="text-lg font-semibold text-zinc-400 mb-2">No data yet</h3>
              <p className="text-sm text-zinc-600">Add papers to your library to see statistics and visualizations.</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">Analytics</h2>
                <button
                  onClick={() => setShowStatsCharts(!showStatsCharts)}
                  className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
                >
                  {showStatsCharts ? <EyeOff size={12} /> : <Eye size={12} />}
                  {showStatsCharts ? 'Hide charts' : 'Show charts'}
                </button>
              </div>

              {showStatsCharts && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {stats.byYear.length > 0 && (
                    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6">
                      <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                        <BarChartIcon size={14} />
                        Papers by Year
                      </h3>
                      <ResponsiveContainer width="100%" height={250}>
                        <BarChart data={stats.byYear}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                          <XAxis dataKey="year" stroke="#71717a" fontSize={11} />
                          <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', fontSize: '12px' }}
                            labelStyle={{ color: '#a1a1aa' }}
                          />
                          <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                            {stats.byYear.map((_, i) => (
                              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {stats.byJournal.length > 0 && (
                    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6">
                      <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                        <BookOpen size={14} />
                        Top Journals
                      </h3>
                      <ResponsiveContainer width="100%" height={250}>
                        <BarChart data={stats.byJournal} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
                          <XAxis type="number" stroke="#71717a" fontSize={11} allowDecimals={false} />
                          <YAxis dataKey="journal" type="category" stroke="#71717a" fontSize={11} width={100} />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', fontSize: '12px' }}
                          />
                          <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                            {stats.byJournal.map((_, i) => (
                              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6">
                <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <Clock size={14} />
                  Recent Additions
                </h3>
                {stats.recentAdditions.length > 0 ? (
                  <div className="space-y-2">
                    {stats.recentAdditions.map((item, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-zinc-800/30 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                            />
                            <span className="text-sm text-zinc-300 truncate max-w-md">{item.title}</span>
                          </div>
                          <span className="text-xs text-zinc-600 flex-shrink-0">{item.ageStr}</span>
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="text-sm text-zinc-600 text-center py-8">No recent additions</p>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
