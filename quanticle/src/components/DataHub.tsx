import React, { useEffect, useState } from 'react';
import { FileText, Database, Activity, GitCommit, Search, RefreshCw } from 'lucide-react';

export default function DataHub() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = () => {
    setLoading(true);
    try {
      const logsStr = localStorage.getItem('research_logs');
      if (logsStr) {
        setLogs(JSON.parse(logsStr));
      } else {
        setLogs([]);
      }
    } catch (e) {
      console.error("Error fetching logs", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  return (
    <div className="flex h-full bg-[#F9F7F2] border border-[#1A1A1A]">
      <div className="w-64 border-r border-[#1A1A1A] bg-[#1A1A1A]/5 p-6 flex flex-col">
        <h3 className="text-[9px] font-bold font-sans uppercase tracking-[0.3em] opacity-50 mb-6 border-b border-[#1A1A1A]/20 pb-4">Modules</h3>
        <div className="space-y-4">
          {[
            { id: 'logs', name: 'Research Logging', icon: Activity },
            { id: 'papers', name: 'Paper Management', icon: FileText },
            { id: 'uploads', name: 'File Uploads', icon: Database },
          ].map(module => (
            <button
              key={module.id}
              className={`w-full flex items-center text-[10px] font-sans font-bold uppercase tracking-widest transition-all pb-2 ${
                module.id === 'logs' ? 'border-b border-[#1A1A1A] opacity-100' : 'border-b border-dotted border-[#1A1A1A]/30 opacity-40 hover:opacity-100'
              }`}
            >
              <module.icon className="w-3.5 h-3.5 mr-3" />
              {module.name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 p-10 overflow-y-auto flex flex-col">
        <div className="flex items-end justify-between mb-10 border-b border-[#1A1A1A] pb-4">
          <div>
             <h2 className="text-4xl font-serif italic tracking-tighter mb-2">Research Console</h2>
             <p className="text-[11px] font-sans uppercase tracking-widest font-bold opacity-60">Verified Records & Data Flywheel</p>
          </div>
          <button onClick={fetchLogs} className="flex items-center text-[9px] font-sans uppercase tracking-widest hover:opacity-70 transition-opacity">
            <RefreshCw className="w-3 h-3 mr-2" /> Sync Data
          </button>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="w-48 space-y-4">
               <div className="h-[1px] bg-[#1A1A1A]/40 w-full animate-pulse" />
               <div className="h-[1px] bg-[#1A1A1A]/40 w-5/6 animate-pulse" />
               <div className="h-[1px] bg-[#1A1A1A]/40 w-4/6 animate-pulse" />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {logs.length === 0 ? (
              <div className="col-span-full py-20 text-center font-serif italic text-sm text-[#1A1A1A]/40">
                No research records logged. Execute a task in the Research Engine.
              </div>
            ) : (
              logs.map(log => (
                <div key={log.id} className="p-6 border border-[#1A1A1A] bg-transparent flex flex-col">
                  <div className="flex justify-between items-start mb-4 border-b border-dotted border-[#1A1A1A]/30 pb-4">
                    <span className="text-[9px] font-sans font-bold uppercase tracking-[0.2em] px-2 py-1 bg-[#1A1A1A] text-[#F9F7F2]">
                      {log.type.replace('-', ' ')}
                    </span>
                    <span className="text-[9px] font-sans uppercase opacity-60">
                      {log.createdAt ? new Date(log.createdAt).toLocaleDateString() : 'Just now'}
                    </span>
                  </div>
                  <div className="flex-1">
                    <p className="font-serif text-sm leading-relaxed line-clamp-4 opacity-90">
                      {log.prompt}
                    </p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-[#1A1A1A]/20">
                    <button className="text-[9px] font-sans font-bold uppercase tracking-widest flex items-center opacity-70 hover:opacity-100 transition-opacity">
                      <Search className="w-3 h-3 mr-2" /> View Abstract Matrix
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
