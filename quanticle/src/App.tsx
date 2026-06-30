import React, { useState } from 'react';
import { Beaker, Search, Network, Cloud, Settings, LogOut } from 'lucide-react';
import ResearchEngine from './components/ResearchEngine';
import WorkspacePanel from './components/WorkspacePanel';
import DataHub from './components/DataHub';

export default function App() {
  const [user, setUser] = useState<any>({ displayName: 'Scholar', email: 'scholar@quanticle.com' });
  const [activeTab, setActiveTab] = useState<'simulate' | 'workspace' | 'datahub'>('simulate');

  const handleLogout = () => {
    // mock logout
  };

  return (
    <div className="flex h-screen bg-[#F9F7F2] text-[#1A1A1A] font-serif select-none">
      {/* Global Sidebar */}
      <div className="w-64 border-r border-[#1A1A1A] bg-[#F9F7F2] flex flex-col">
        <div className="h-20 flex flex-col justify-center px-6 border-b border-[#1A1A1A]">
           <span className="font-black text-2xl tracking-tighter uppercase">Quantcile</span>
           <p className="text-[9px] font-sans uppercase tracking-[0.3em] opacity-60">Research Group</p>
        </div>
        
        <div className="p-6 space-y-4 flex-1">
          <p className="text-[10px] font-sans font-bold uppercase tracking-widest opacity-40 mb-2">Indices</p>
          <button 
            onClick={() => setActiveTab('simulate')}
            className={`w-full flex items-center px-3 py-2 text-[11px] font-sans uppercase tracking-widest font-bold transition-all ${
              activeTab === 'simulate' ? 'border border-[#1A1A1A] bg-[#1A1A1A]/5' : 'border border-transparent opacity-60 hover:opacity-100 hover:border-[#1A1A1A]/20'
            }`}
          >
            <Beaker className="w-4 h-4 mr-3" />
            Research Engine
          </button>
          
          <button 
            onClick={() => setActiveTab('workspace')}
            className={`w-full flex items-center px-3 py-2 text-[11px] font-sans uppercase tracking-widest font-bold transition-all ${
              activeTab === 'workspace' ? 'border border-[#1A1A1A] bg-[#1A1A1A]/5' : 'border border-transparent opacity-60 hover:opacity-100 hover:border-[#1A1A1A]/20'
            }`}
          >
            <Cloud className="w-4 h-4 mr-3" />
            Integrations
          </button>
          
          <button 
            onClick={() => setActiveTab('datahub')}
            className={`w-full justify-between flex items-center px-3 py-2 text-[11px] font-sans uppercase tracking-widest font-bold transition-all ${
              activeTab === 'datahub' ? 'border border-[#1A1A1A] bg-[#1A1A1A]/5' : 'border border-transparent opacity-60 hover:opacity-100 hover:border-[#1A1A1A]/20'
            }`}
          >
            <div className="flex items-center">
              <Network className="w-4 h-4 mr-3" />
              Data Hub
            </div>
          </button>
        </div>

        <div className="p-6 border-t border-[#1A1A1A]">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center truncate">
              {user?.photoURL ? (
                <img src={user.photoURL} alt="Avatar" className="w-8 h-8 border border-[#1A1A1A] grayscale" />
              ) : (
                <div className="w-8 h-8 border border-[#1A1A1A] flex items-center justify-center bg-[#F9F7F2]">
                  <span className="text-[10px] font-sans font-bold uppercase">{user?.email?.charAt(0)}</span>
                </div>
              )}
              <div className="ml-3 truncate font-sans">
                <p className="text-[11px] font-bold uppercase tracking-widest truncate">{user?.displayName || 'Scholar'}</p>
                <p className="text-[9px] uppercase tracking-widest opacity-60 truncate">{user?.email}</p>
              </div>
            </div>
          </div>
          
          <button 
            onClick={handleLogout}
            className="w-full flex items-center justify-center px-3 py-3 border border-[#1A1A1A] text-[10px] font-sans font-bold uppercase tracking-widest hover:bg-[#1A1A1A] hover:text-[#F9F7F2] transition-colors"
          >
            <LogOut className="w-3 h-3 mr-2" />
            Terminate Session
          </button>
        </div>
      </div>

      {/* Main Canvas */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="h-20 flex items-center justify-between px-8 border-b border-[#1A1A1A]">
          <h2 className="text-[11px] font-sans font-bold uppercase tracking-widest">
            {activeTab === 'simulate' ? 'Simulation Engine Focus' : activeTab === 'datahub' ? 'Data Index' : 'Connected Workspace Protocol'}
          </h2>
          <div className="flex flex-row items-center space-x-3 text-[9px] font-sans uppercase tracking-[0.2em] font-bold text-right">
             <div>
               <p>Vol. 12 — Issue 04</p>
               <p className="opacity-60 italic">Online Status</p>
             </div>
             <div className="w-1.5 h-1.5 bg-[#1A1A1A] animate-pulse ml-2"></div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-10 bg-[#F9F7F2]">
          {activeTab === 'simulate' ? <ResearchEngine /> : activeTab === 'datahub' ? <DataHub /> : <WorkspacePanel />}
        </main>
      </div>
    </div>
  );
}
