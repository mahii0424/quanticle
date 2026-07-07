import React, { useState, useEffect } from "react";
import {
  Download, FileText, ScrollText, BookOpen, FolderGit,
  FlaskConical, FileSpreadsheet, Archive, ChevronRight,
  Check, Copy, AlertCircle, RefreshCw, FileDown, Printer,
  ExternalLink, Loader2
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { Paper, Project, ExperimentLog, Protocol } from "../types";

interface ExportableItem {
  id: string;
  type: "manuscript" | "protocol" | "paper" | "log" | "project";
  title: string;
  subtitle: string;
  date: string;
  content: string;
  wordCount?: number;
}

export default function ExportCenter() {
  const { accessToken } = useAuth();
  
  const [items, setItems] = useState<ExportableItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [exportFormat, setExportFormat] = useState<"markdown" | "json" | "txt">("markdown");
  const [exporting, setExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"manuscript" | "protocol" | "paper" | "log">("manuscript");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    fetchExportableData();
  }, [accessToken]);

  const fetchExportableData = async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    const allItems: ExportableItem[] = [];

    try {
      // Fetch manuscripts
      const manuscriptRes = await fetchWithErrorHandling<any[]>("/api/export/manuscripts", undefined, accessToken);
      if (manuscriptRes.success && manuscriptRes.data) {
        manuscriptRes.data.forEach((m: any) => {
          allItems.push({
            id: `ms-${m.id}`,
            type: "manuscript",
            title: m.title || "Untitled Manuscript",
            subtitle: `${m.word_count || 0} words`,
            date: m.created_at || new Date().toISOString(),
            content: m.content || "",
            wordCount: m.word_count
          });
        });
      }
    } catch (e) {
      console.warn("[ExportCenter] Failed to load manuscripts:", e);
    }

    try {
      // Fetch protocols
      const protocolRes = await fetchWithErrorHandling<any[]>("/api/protocols", undefined, accessToken);
      if (protocolRes.success && protocolRes.data) {
        protocolRes.data.forEach((p: any) => {
          allItems.push({
            id: `pt-${p.id}`,
            type: "protocol",
            title: p.type || "Protocol",
            subtitle: `Created ${new Date(p.created_at).toLocaleDateString()}`,
            date: p.created_at,
            content: p.output_markdown || ""
          });
        });
      }
    } catch (e) {
      console.warn("[ExportCenter] Failed to load protocols:", e);
    }

    try {
      // Fetch papers
      const papersRes = await fetchWithErrorHandling<any[]>("/api/papers", undefined, accessToken);
      if (papersRes.success && papersRes.data) {
        papersRes.data.forEach((p: any) => {
          const paperContent = `# ${p.title || "Untitled"}\n**Authors:** ${p.authors || "Unknown"}\n**Year:** ${p.year || "N/A"}\n**Journal:** ${p.journal || "N/A"}\n**DOI:** ${p.doi || "N/A"}\n\n## Abstract\n${p.abstract || "No abstract available."}
${p.summary_json ? `\n## Summary\n**Background:** ${p.summary_json.background || ""}\n**Methods:** ${p.summary_json.methods || ""}\n**Key Results:** ${p.summary_json.key_results || ""}\n**Conclusions:** ${p.summary_json.conclusions || ""}` : ""}`;
          allItems.push({
            id: `pp-${p.id}`,
            type: "paper",
            title: p.title || "Untitled Paper",
            subtitle: `${p.authors || "Unknown"} (${p.year || "N/A"})`,
            date: p.created_at,
            content: paperContent
          });
        });
      }
    } catch (e) {
      console.warn("[ExportCenter] Failed to load papers:", e);
    }

    try {
      // Fetch protocols (for experiment logs we need projects)
      const projectsRes = await fetchWithErrorHandling<any[]>("/api/projects", undefined, accessToken);
      if (projectsRes.success && projectsRes.data) {
        for (const project of projectsRes.data.slice(0, 3)) {
          try {
            const logsRes = await fetchWithErrorHandling<any[]>(`/api/projects/${project.id}/logs`, undefined, accessToken);
            if (logsRes.success && logsRes.data) {
              logsRes.data.forEach((l: any) => {
                const logContent = `# Experiment Log\n**Date:** ${l.date || "N/A"}\n**Project:** ${project.title}\n\n## Hypothesis\n${l.hypothesis || "N/A"}\n\n## Methodology\n${l.methodology || "N/A"}\n\n## Result\n${l.result || "N/A"}\n\n## Conclusion\n${l.conclusion || "N/A"}`;
                allItems.push({
                  id: `lg-${l.id}`,
                  type: "log",
                  title: l.hypothesis?.slice(0, 60) || "Experiment Log",
                  subtitle: `${project.title} · ${l.date || "N/A"}`,
                  date: l.created_at || l.date,
                  content: logContent
                });
              });
            }
          } catch { /* skip individual project failures */ }
        }
      }
    } catch (e) {
      console.warn("[ExportCenter] Failed to load logs:", e);
    }

    // Sort by date (newest first)
    allItems.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    setItems(allItems);
    setLoading(false);
  };

  const filteredItems = items.filter(item => {
    if (activeTab !== item.type) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
    }
    return true;
  });

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    const allIds = new Set(filteredItems.map(i => i.id));
    setSelectedIds(prev => {
      // If all currently filtered are selected, deselect all
      const allSelected = filteredItems.every(i => prev.has(i.id));
      if (allSelected) return new Set();
      // Otherwise merge
      return new Set([...prev, ...allIds]);
    });
  };

  const handleExport = async () => {
    if (selectedIds.size === 0) return;
    setExporting(true);
    setExportSuccess(null);

    const selectedItems = items.filter(i => selectedIds.has(i.id));
    const now = new Date().toISOString().split("T")[0];
    let output = "";
    let filename = "";

    if (exportFormat === "markdown") {
      if (selectedItems.length === 1) {
        // Single item: use the existing markdown endpoint
        const item = selectedItems[0];
        try {
          const resp = await fetch("/api/export/markdown", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${accessToken}`
            },
            body: JSON.stringify({
              content: item.content,
              title: item.title,
              type: item.type
            })
          });
          if (resp.ok) {
            const blob = await resp.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = item.title.replace(/[^a-z0-9]/gi, "-").toLowerCase() + ".md";
            a.click();
            URL.revokeObjectURL(url);
            setExportSuccess(`Exported "${item.title}" as Markdown`);
            setTimeout(() => setExportSuccess(null), 3000);
          }
        } catch {
          // Fallback to client-side export
          doClientExport();
        }
      } else {
        // Multiple items: compile a combined document
        doClientExport();
      }
    } else if (exportFormat === "json") {
      const jsonData = selectedItems.map(i => ({
        type: i.type,
        title: i.title,
        subtitle: i.subtitle,
        date: i.date,
        content: i.content,
        wordCount: i.wordCount
      }));
      output = JSON.stringify(jsonData, null, 2);
      filename = `quanticle-export-${now}.json`;
      downloadFile(output, filename, "application/json");
      setExportSuccess(`Exported ${selectedItems.length} items as JSON`);
      setTimeout(() => setExportSuccess(null), 3000);
    } else {
      doClientExport();
    }

    setExporting(false);

    function doClientExport() {
      const header = `# Quanticle Research Export\n**Generated:** ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}\n**Items:** ${selectedItems.length}\n\n---\n\n`;
      const body = selectedItems.map((item, i) => {
        return `## ${i + 1}. ${item.title}\n**Type:** ${item.type}  \n**Date:** ${new Date(item.date).toLocaleDateString()}\n\n${item.content}\n\n---\n`;
      }).join("\n");

      output = header + body;
      filename = `quanticle-research-export-${now}.md`;
      downloadFile(output, filename, "text/markdown");
      setExportSuccess(`Exported ${selectedItems.length} items as ${exportFormat}`);
      setTimeout(() => setExportSuccess(null), 3000);
    }

    function downloadFile(content: string, name: string, mimeType: string) {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const getTabIcon = (tab: string) => {
    switch (tab) {
      case "manuscript": return <ScrollText className="w-4 h-4" />;
      case "protocol": return <FlaskConical className="w-4 h-4" />;
      case "paper": return <BookOpen className="w-4 h-4" />;
      case "log": return <FileText className="w-4 h-4" />;
      default: return <FileDown className="w-4 h-4" />;
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "manuscript": return <ScrollText className="w-4 h-4 text-[#8b5cf6]" />;
      case "protocol": return <FlaskConical className="w-4 h-4 text-amber-400" />;
      case "paper": return <BookOpen className="w-4 h-4 text-blue-400" />;
      case "log": return <FileText className="w-4 h-4 text-purple-400" />;
      default: return <FileDown className="w-4 h-4 text-gray-400" />;
    }
  };

  const typeCounts = {
    manuscript: items.filter(i => i.type === "manuscript").length,
    protocol: items.filter(i => i.type === "protocol").length,
    paper: items.filter(i => i.type === "paper").length,
    log: items.filter(i => i.type === "log").length,
  };

  // Export entire portfolio function
  const handleExportPortfolio = async () => {
    if (items.length === 0) {
      setError('No items available to export.');
      setTimeout(() => setError(null), 3000);
      return;
    }
    setExporting(true);
    const now = new Date().toISOString().split('T')[0];
    
    // Build a comprehensive portfolio document
    const header = `# Quanticle Research Portfolio\n**Generated:** ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}\n**Total Items:** ${items.length}\n**Included:** ${items.filter(i => ['manuscript', 'protocol', 'paper', 'log'].includes(i.type)).length} research artifacts\n\n---\n\n`;
    
    const body = items.map((item, i) => {
      const typeLabel = item.type === 'manuscript' ? 'Manuscript' : item.type === 'protocol' ? 'Protocol' : item.type === 'paper' ? 'Paper' : 'Experiment Log';
      return `## ${i + 1}. ${typeLabel}: ${item.title}\n**Date:** ${new Date(item.date).toLocaleDateString()}\n**Details:** ${item.subtitle}\n\n${item.content}\n\n---\n`;
    }).join('\n');

    const output = header + body;
    const filename = `quanticle-portfolio-${now}.md`;
    
    const blob = new Blob([output], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    
    setExportSuccess(`Exported full portfolio (${items.length} items)`);
    setTimeout(() => setExportSuccess(null), 3000);
    setExporting(false);
  };

  return (
    <div className="space-y-6 text-left" role="region" aria-label="Export Center">
      {/* Header */}
      <div className="bg-[#1f1634] border-2 border-[#322154] p-6">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Archive className="w-5 h-5 text-[#8b5cf6]" />
              <h2 className="text-xl font-black font-display text-white tracking-tight">
                Export Center
              </h2>
            </div>
            <p className="text-sm text-[#8b5cf6] mt-1">
              Export your research data — manuscripts, protocols, papers, and experiment logs
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchExportableData}
              disabled={loading}
              className="px-3 py-1.5 bg-[#322154] border border-[#322154] hover:border-[#8b5cf6]/30 text-[#8b5cf6] hover:text-[#8b5cf6] text-[13px] font-mono font-bold tracking-wider transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              aria-label="Refresh exportable data"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Export action bar */}
      <div className="bg-[#1f1634] border-2 border-[#322154] p-4 flex flex-wrap items-center justify-between gap-3" role="toolbar" aria-label="Export controls">
        <div className="flex items-center gap-3">
          {/* Format selector */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="export-format" className="text-[12px] font-mono font-bold tracking-widest text-[rgba(196,181,253,0.5)]">
              Format:
            </label>
            <select
              id="export-format"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as any)}
              className="bg-[#0a080f] border border-[#322154] text-sm text-white px-2 py-1 font-mono focus:outline-none focus:border-[#8b5cf6]/40 cursor-pointer"
              aria-label="Export format"
            >
              <option value="markdown">Markdown (.md)</option>
              <option value="json">JSON (.json)</option>
              <option value="txt">Plain Text (.txt)</option>
            </select>
          </div>

          <button
            onClick={selectAll}
            className="px-3 py-1.5 bg-[#322154] border border-[#322154] hover:border-[#8b5cf6]/30 text-[#8b5cf6] hover:text-[#8b5cf6] text-[12px] font-mono font-bold tracking-wider transition-all cursor-pointer"
            aria-label={filteredItems.every(i => selectedIds.has(i.id)) ? "Deselect all" : "Select all visible"}
          >
            {filteredItems.every(i => selectedIds.has(i.id)) ? "Deselect All" : "Select All"}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleExportPortfolio}
            disabled={items.length === 0 || exporting}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:bg-amber-500/30 text-slate-950 font-bold text-sm font-mono tracking-wider transition-all flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            aria-label="Export entire research portfolio"
            title="Export ALL research items as a single comprehensive portfolio"
          >
            {exporting ? (
              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Compiling...</>
            ) : (
              <><Archive className="w-3.5 h-3.5" /> Export Portfolio ({items.length})
            </>
            )}
          </button>
          <span className="text-[13px] font-mono text-[rgba(196,181,253,0.5)]">
            {selectedIds.size} of {items.length} selected
          </span>
          <button
            onClick={handleExport}
            disabled={selectedIds.size === 0 || exporting}
            className="px-4 py-2 bg-[#8b5cf6] hover:bg-[#8b5cf6] disabled:bg-[#8b5cf6]/30 text-slate-950 font-bold text-sm font-mono tracking-wider transition-all flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            aria-label={`Export ${selectedIds.size} selected items`}
          >
            {exporting ? (
              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Exporting...</>
            ) : (
              <><Download className="w-3.5 h-3.5" /> Export Selected</>
            )}
          </button>
        </div>
      </div>

      {/* Success toast */}
      {exportSuccess && (
        <div className="bg-emerald-950/40 border border-emerald-500/30 px-4 py-3 text-[14px] font-mono text-emerald-400 flex items-center gap-2 animate-fade-in" role="alert">
          <Check className="w-4 h-4" /> {exportSuccess}
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="bg-rose-950/40 border border-rose-500/30 px-4 py-3 text-[14px] font-mono text-rose-400 flex items-center gap-2" role="alert">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-[#322154]" role="tablist" aria-label="Export categories">
        {[
          { id: "manuscript" as const, label: "Manuscripts", count: typeCounts.manuscript },
          { id: "protocol" as const, label: "Protocols", count: typeCounts.protocol },
          { id: "paper" as const, label: "Papers", count: typeCounts.paper },
          { id: "log" as const, label: "Experiment Logs", count: typeCounts.log },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`flex items-center gap-2 px-4 py-2.5 text-[13px] font-mono font-bold tracking-wider transition-all border-b-2 cursor-pointer ${
              activeTab === tab.id
                ? "border-[#8b5cf6] text-[#8b5cf6] bg-[#8b5cf6]/5"
                : "border-transparent text-[rgba(196,181,253,0.5)] hover:text-white hover:border-[rgba(196,181,253,0.5)]"
            }`}
          >
            {getTabIcon(tab.id)}
            {tab.label}
            <span className={`text-[11px] px-1.5 py-0.5 rounded-full ${
              activeTab === tab.id ? "bg-[#8b5cf6]/20 text-[#8b5cf6]" : "bg-[#322154] text-[rgba(196,181,253,0.5)]"
            }`}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search within selected category..."
          className="w-full bg-[#0a080f] border border-[#322154] px-3 py-2 text-sm text-white placeholder-[rgba(196,181,253,0.5)] font-mono focus:outline-none focus:border-[#8b5cf6]/40"
          aria-label="Search exportable items"
        />
      </div>

      {/* Item list */}
      <div className="bg-[#1f1634] border-2 border-[#322154] min-h-[300px]" role="tabpanel" aria-label={`${activeTab} items`}>
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="flex items-center gap-2 text-[13px] text-[#8b5cf6] font-mono">
              <RefreshCw className="w-4 h-4 animate-spin" />
              Loading exportable data...
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <Archive className="w-8 h-8 text-[rgba(196,181,253,0.5)] mx-auto" />
            <p className="text-sm text-[rgba(196,181,253,0.5)] font-mono">
              {searchQuery
                ? "No items match your search."
                : `No ${activeTab}s to export yet. Create some research content first.`
              }
            </p>
            <button
              onClick={() => setSearchQuery("")}
              className="text-[13px] text-[#8b5cf6] hover:text-[#c4b5fd] font-mono underline cursor-pointer"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#322154]" role="list" aria-label={`${activeTab} items`}>
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className={`flex items-center gap-4 p-4 hover:bg-[#322154]/50 transition-colors cursor-pointer ${
                  selectedIds.has(item.id) ? "bg-[#8b5cf6]/5 border-l-2 border-l-[#8b5cf6]" : "border-l-2 border-l-transparent"
                }`}
                onClick={() => toggleSelect(item.id)}
                role="listitem"
                aria-selected={selectedIds.has(item.id)}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleSelect(item.id); } }}
              >
                {/* Checkbox */}
                <div className="flex-shrink-0">
                  <div className={`w-5 h-5 border-2 flex items-center justify-center transition-all ${
                    selectedIds.has(item.id)
                      ? "bg-[#8b5cf6] border-[#8b5cf6]"
                      : "border-[#322154] hover:border-[#8b5cf6]/50"
                  }`}>
                    {selectedIds.has(item.id) && <Check className="w-3 h-3 text-slate-950" />}
                  </div>
                </div>

                {/* Icon */}
                <div className="flex-shrink-0">
                  {getTypeIcon(item.type)}
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate">{item.title}</p>
                  <p className="text-[13px] text-[#8b5cf6] font-mono truncate">{item.subtitle}</p>
                </div>

                {/* Date */}
                <div className="flex-shrink-0 text-right">
                  <p className="text-[13px] text-[rgba(196,181,253,0.5)] font-mono">
                    {new Date(item.date).toLocaleDateString()}
                  </p>
                  {item.wordCount && (
                    <p className="text-[11px] text-[rgba(196,181,253,0.5)] font-mono">{item.wordCount} words</p>
                  )}
                </div>

                {/* Chevron */}
                <ChevronRight className="w-3.5 h-3.5 text-[rgba(196,181,253,0.5)] flex-shrink-0" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Summary footer */}
      {items.length > 0 && (
        <div className="bg-[#1f1634] border-2 border-[#322154] p-3 text-[12px] font-mono text-[rgba(196,181,253,0.5)] text-center">
          {items.length} total exportable items · {typeCounts.manuscript} manuscripts ·{" "}
          {typeCounts.protocol} protocols · {typeCounts.paper} papers · {typeCounts.log} experiment logs
        </div>
      )}
    </div>
  );
}
