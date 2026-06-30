import React, { useState } from 'react';
import { Loader2, Database, Bookmark, GitPullRequest, Workflow, FileText } from 'lucide-react';
import NotebookWidget from './NotebookWidget';

type TaskType = 'simulation' | 'systematic-review' | 'meta-analysis' | 'protocol-generator';

export default function ResearchEngine() {
  const [activeTab, setActiveTab] = useState<TaskType>('systematic-review');
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const performTask = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/research-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskType: activeTab, input: prompt })
      });
      if (!res.ok) throw new Error("Failed to process task");
      const data = await res.json();
      setResult(data);

      // Save to Data Hub (local storage)
      const existingLogsStr = localStorage.getItem('research_logs');
      const existingLogs = existingLogsStr ? JSON.parse(existingLogsStr) : [];
      
      const newLog = {
        id: Date.now().toString(),
        type: activeTab,
        prompt,
        result: data,
        createdAt: new Date().toISOString()
      };
      
      localStorage.setItem('research_logs', JSON.stringify([newLog, ...existingLogs]));
      
    } catch (e) {
      console.error(e);
      alert("Error generating output");
    } finally {
      setLoading(false);
    }
  };

  const renderResult = () => {
    if (!result) return null;

    if (activeTab === 'systematic-review') {
      return (
        <div className="space-y-6">
          <Section title="PICO Question" content={result.pico} />
          <Section title="Search Strings" content={result.searchStrings?.join('\n')} />
          <Section title="PRISMA Workflow" content={result.workflow} />
          <Section title="Quality Assessment" content={result.qualityAssessment} />
        </div>
      );
    }
    if (activeTab === 'meta-analysis') {
      return (
        <div className="space-y-6">
          <Section title="Effect Size (d, OR, RR)" content={result.effectSize} />
          <Section title="Pooled Estimates & Plots" content={result.pooledEstimates} />
          <Section title="Heterogeneity" content={result.heterogeneity} />
          <Section title="Sensitivity Analysis" content={result.sensitivity} />
        </div>
      );
    }
    if (activeTab === 'protocol-generator') {
      return (
        <div className="space-y-6">
          <Section title="Materials List" content={result.materials?.join('\n')} />
          <Section title="Step-by-Step Protocol" content={result.protocol?.join('\n')} />
          <Section title="Scientific Parameter Explanation" content={result.parametersExplanation} />
          <Section title="Troubleshooting Guide" content={result.troubleshooting} />
        </div>
      );
    }
    return null;
  };

  return (
    <div className="flex flex-col h-full bg-[#F9F7F2] border border-[#1A1A1A]">
      <div className="flex border-b border-[#1A1A1A] bg-[#1A1A1A]/5">
        {[
          { id: 'systematic-review', label: 'Systematic Review' },
          { id: 'simulation', label: 'Simulation Assist' },
          { id: 'meta-analysis', label: 'Meta-Analysis' },
          { id: 'protocol-generator', label: 'Protocol Gen' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => { setActiveTab(tab.id as TaskType); setResult(null); setPrompt(""); }}
            className={`px-6 py-4 text-[10px] font-sans font-bold uppercase tracking-widest transition-all ${
              activeTab === tab.id ? 'border-b-2 border-[#1A1A1A] bg-[#F9F7F2] opacity-100' : 'opacity-50 hover:opacity-100 hover:bg-[#F9F7F2]/50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        {activeTab === 'simulation' ? (
           <NotebookWidget />
        ) : (
           <div className="p-10 flex flex-col h-full">
              <h2 className="text-4xl font-serif italic tracking-tighter mb-2">
                {activeTab.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase())}
              </h2>
              <p className="text-[11px] font-sans font-bold uppercase tracking-widest opacity-60 mb-8 pb-4 border-b border-dotted border-[#1A1A1A]/30">
                Execute structured laboratory queries and analysis.
              </p>

              <div className="flex-1 grid grid-cols-12 gap-10">
                <div className="col-span-5 flex flex-col">
                  <div className="relative flex-1 min-h-[300px]">
                    <textarea
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Define your parameters..."
                      className="w-full h-full bg-transparent border border-[#1A1A1A] border-dashed p-6 font-serif text-sm text-[#1A1A1A] placeholder:text-[#1A1A1A]/30 placeholder:italic focus:outline-none focus:border-solid resize-none"
                    />
                    <button
                      onClick={performTask}
                      disabled={loading || !prompt.trim()}
                      className="absolute bottom-6 right-6 bg-[#1A1A1A] hover:bg-black text-[#F9F7F2] px-6 py-3 font-sans font-bold text-[10px] uppercase tracking-widest flex items-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loading ? <Loader2 className="w-3 h-3 mr-2 animate-spin" /> : <Workflow className="w-3 h-3 mr-2" />}
                      {loading ? "Synthesizing..." : "Execute Parameter"}
                    </button>
                  </div>
                </div>

                <div className="col-span-7 border-l border-[#1A1A1A] pl-10 flex flex-col">
                   <h3 className="text-[11px] font-sans font-bold uppercase tracking-widest mb-6 opacity-40">Output Matrix</h3>
                   <div className="flex-1 overflow-y-auto pr-4">
                     {loading && (
                       <div className="space-y-4">
                         <div className="h-[1px] bg-[#1A1A1A]/40 w-full animate-pulse" />
                         <div className="h-[1px] bg-[#1A1A1A]/40 w-5/6 animate-pulse" />
                         <div className="h-[1px] bg-[#1A1A1A]/40 w-4/6 animate-pulse" />
                       </div>
                     )}
                     {!loading && !result && (
                       <div className="h-full flex flex-col items-center justify-center text-[#1A1A1A]/30 font-serif italic text-sm text-center">
                         Awaiting parameter input for synthesis. Results will be stored in your Data Hub automatically.
                       </div>
                     )}
                     {!loading && result && renderResult()}
                   </div>
                </div>
              </div>
           </div>
        )}
      </div>
    </div>
  );
}

function Section({ title, content }: { title: string, content?: string }) {
  if (!content) return null;
  return (
    <div className="mb-6 p-6 border border-[#1A1A1A] bg-transparent">
      <h4 className="text-[10px] font-sans font-bold uppercase tracking-widest border-b border-[#1A1A1A]/20 pb-2 mb-4 opacity-60">
        {title}
      </h4>
      <div className="text-sm font-serif whitespace-pre-wrap leading-relaxed opacity-90">
        {content}
      </div>
    </div>
  );
}
