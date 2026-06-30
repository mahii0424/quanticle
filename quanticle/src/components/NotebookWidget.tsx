import React, { useState } from 'react';
import { Play, FileJson, Loader2 } from 'lucide-react';
import { JupyterNotebook } from '../types';

export default function NotebookWidget() {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [notebook, setNotebook] = useState<JupyterNotebook | null>(null);

  const generateNotebook = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/generate-notebook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt })
      });
      if (!res.ok) throw new Error("Failed to generate notebook");
      const data = await res.json();
      setNotebook(data);
      
      const existingLogsStr = localStorage.getItem('research_logs');
      const existingLogs = existingLogsStr ? JSON.parse(existingLogsStr) : [];
      const newLog = {
        id: Date.now().toString(),
        type: 'simulation',
        prompt,
        result: { note: "Notebook generated" },
        createdAt: new Date().toISOString()
      };
      localStorage.setItem('research_logs', JSON.stringify([newLog, ...existingLogs]));
    } catch (e) {
      console.error(e);
      alert("Error generating notebook");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!notebook) return;
    const blob = new Blob([JSON.stringify(notebook, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "simulation.ipynb";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full bg-transparent">
      <div className="p-10 border-b border-[#1A1A1A] border-dashed bg-transparent">
        <h2 className="text-4xl font-serif italic tracking-tighter mb-2">Simulation Engine</h2>
        <p className="text-[11px] font-sans font-bold uppercase tracking-widest opacity-60 mb-6">Describe your experiment to generate a complete Jupyter notebook simulation.</p>
        <div className="relative">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Simulate PCR amplification of a 500bp DNA fragment acros..."
            className="w-full bg-transparent border border-[#1A1A1A] p-6 text-xl font-serif text-[#1A1A1A] placeholder:text-[#1A1A1A]/30 placeholder:italic focus:outline-none focus:border-dashed resize-none h-40"
          />
          <button
            onClick={generateNotebook}
            disabled={loading || !prompt.trim()}
            className="absolute bottom-6 right-6 bg-[#1A1A1A] hover:bg-black text-[#F9F7F2] px-6 py-3 font-sans font-bold text-[10px] uppercase tracking-widest flex items-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? <Loader2 className="w-3 h-3 mr-2 animate-spin" /> : <Play className="w-3 h-3 mr-2" />}
            {loading ? "Generating..." : "Generate Notebook"}
          </button>
        </div>
      </div>
      
      <div className="flex-1 p-10 overflow-y-auto bg-transparent">
        {!notebook && !loading && (
          <div className="h-full flex flex-col items-center justify-center text-[#1A1A1A]/40">
            <FileJson className="w-12 h-12 mb-4" />
            <p className="font-serif italic">Your generated notebook will appear here.</p>
          </div>
        )}
        
        {loading && (
          <div className="h-full flex flex-col items-center justify-center">
            <div className="w-64 space-y-4">
              <div className="h-[1px] bg-[#1A1A1A]/40 w-full animate-pulse" />
              <div className="h-[1px] bg-[#1A1A1A]/40 w-5/6 animate-pulse" />
              <div className="h-[1px] bg-[#1A1A1A]/40 w-4/6 animate-pulse" />
            </div>
          </div>
        )}

        {notebook && !loading && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="flex items-end justify-between mb-8 border-b border-[#1A1A1A] pb-4">
              <div>
                 <h3 className="text-[11px] font-sans font-bold uppercase tracking-widest">Generated Simulation</h3>
                 <p className="text-[9px] font-sans uppercase opacity-60 tracking-[0.2em] mt-1">Ready for execution</p>
              </div>
              <button
                onClick={handleDownload}
                className="text-[10px] uppercase tracking-widest font-bold px-4 py-2 border border-[#1A1A1A] hover:bg-[#1A1A1A] hover:text-[#F9F7F2] transition-colors flex items-center"
              >
                <FileJson className="w-3 h-3 mr-2" />
                Export .ipynb
              </button>
            </div>
            {notebook.cells.map((cell, i) => (
              <div key={i} className={`p-6 border border-[#1A1A1A] ${cell.cell_type === 'code' ? 'bg-[#1A1A1A] text-[#F9F7F2] font-mono text-[11px] leading-relaxed' : 'bg-transparent border-dashed text-[#1A1A1A] font-serif text-sm leading-relaxed'}`}>
                {cell.cell_type === 'code' && <div className="text-[9px] font-sans font-bold uppercase tracking-widest text-[#F9F7F2]/40 mb-4 border-b border-[#F9F7F2]/20 pb-2">In [ ]:</div>}
                <pre className="whitespace-pre-wrap">{cell.source.join("")}</pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
