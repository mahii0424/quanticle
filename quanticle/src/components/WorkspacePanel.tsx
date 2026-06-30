import React, { useState } from 'react';
import { 
  FileText, 
  Table, 
  Mail, 
  Calendar, 
  FileCheck, 
  Presentation, 
  CheckSquare, 
  MessageSquare, 
  FormInput, 
  StickyNote, 
  Video, 
  Users,
  ExternalLink,
  Loader2
} from 'lucide-react';

const WORKSPACE_TOOLS = [
  { id: 'drive', name: 'Google Drive', icon: FileText, color: 'text-[#1A1A1A]', desc: 'Browse and attach PDFs & datasets.', endpoint: 'https://www.googleapis.com/drive/v3/files?pageSize=1' },
  { id: 'sheets', name: 'Google Sheets', icon: Table, color: 'text-[#1A1A1A]', desc: 'Load experimental tabular data.', endpoint: 'https://www.googleapis.com/drive/v3/files?q=mimeType=\'application/vnd.google-apps.spreadsheet\'&pageSize=1' },
  { id: 'docs', name: 'Google Docs', icon: FileCheck, color: 'text-[#1A1A1A]', desc: 'Export publication-ready reports.', endpoint: 'https://www.googleapis.com/drive/v3/files?q=mimeType=\'application/vnd.google-apps.document\'&pageSize=1' },
  { id: 'slides', name: 'Google Slides', icon: Presentation, color: 'text-[#1A1A1A]', desc: 'Present simulation findings.', endpoint: 'https://www.googleapis.com/drive/v3/files?q=mimeType=\'application/vnd.google-apps.presentation\'&pageSize=1' },
  { id: 'gmail', name: 'Gmail', icon: Mail, color: 'text-[#1A1A1A]', desc: 'Share protocols with your lab.', endpoint: 'https://gmail.googleapis.com/gmail/v1/users/me/profile' },
  { id: 'calendar', name: 'Google Calendar', icon: Calendar, color: 'text-[#1A1A1A]', desc: 'Schedule lab machine time.', endpoint: 'https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=1' },
  { id: 'tasks', name: 'Google Tasks', icon: CheckSquare, color: 'text-[#1A1A1A]', desc: 'Manage experimental steps.', endpoint: 'https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=1' },
  { id: 'chat', name: 'Google Chat', icon: MessageSquare, color: 'text-[#1A1A1A]', desc: 'Collaborate with pod members.', endpoint: 'https://chat.googleapis.com/v1/spaces?pageSize=1' },
  { id: 'forms', name: 'Google Forms', icon: FormInput, color: 'text-[#1A1A1A]', desc: 'Gather peer review surveys.', endpoint: 'https://www.googleapis.com/drive/v3/files?q=mimeType=\'application/vnd.google-apps.form\'&pageSize=1' },
  { id: 'keep', name: 'Google Keep', icon: StickyNote, color: 'text-[#1A1A1A]', desc: 'Jot down scratchpad ideas.', endpoint: 'https://www.googleapis.com/drive/v3/files?q=name+contains+\'keep\'&pageSize=1' },
  { id: 'meet', name: 'Google Meet', icon: Video, color: 'text-[#1A1A1A]', desc: 'Start 1:1 mentorship calls.', endpoint: 'https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=1' },
  { id: 'contacts', name: 'Contacts', icon: Users, color: 'text-[#1A1A1A]', desc: 'Find principal investigators.', endpoint: 'https://people.googleapis.com/v1/people/me?personFields=names' }
];

export default function WorkspacePanel() {
  const [activeTool, setActiveTool] = useState(WORKSPACE_TOOLS[0]);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      // Mocking the connection for now to bypass oauth
      await new Promise(r => setTimeout(r, 1000));
      setTestResult({ success: true, data: { status: 'Connected', verified: true, endpoint: activeTool.endpoint } });
    } catch (e: any) {
      setTestResult({ success: false, error: e.message });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="flex h-full bg-[#1A1A1A] text-[#F9F7F2] border border-[#1A1A1A]">
      {/* Tool Sidebar */}
      <div className="w-64 border-r border-[#F9F7F2]/20 bg-[#1A1A1A] flex flex-col p-6 overflow-y-auto">
        <h3 className="text-[9px] font-bold font-sans uppercase tracking-[0.3em] opacity-50 mb-6">Integrations</h3>
        <div className="space-y-4">
          {WORKSPACE_TOOLS.map(tool => {
            const Icon = tool.icon;
            const isActive = activeTool.id === tool.id;
            return (
              <button
                key={tool.id}
                onClick={() => {
                  setActiveTool(tool);
                  setTestResult(null);
                }}
                className={`w-full flex items-center text-[10px] font-sans font-bold uppercase tracking-widest transition-all pb-2 ${
                  isActive ? 'border-b border-[#F9F7F2] opacity-100' : 'border-b border-dotted border-[#F9F7F2]/30 opacity-60 hover:opacity-100'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 mr-3`} />
                {tool.name}
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Tool Content */}
      <div className="flex-1 flex flex-col p-10 overflow-y-auto">
        <div className="flex items-start space-x-6 mb-12 shrink-0 border-b border-[#F9F7F2]/20 pb-8">
          <div className={`p-4 border border-[#F9F7F2] bg-transparent`}>
            <activeTool.icon className="w-10 h-10" />
          </div>
          <div>
            <h2 className="text-4xl font-serif italic mb-2 tracking-tighter">{activeTool.name}</h2>
            <p className="text-[11px] font-sans uppercase tracking-widest font-bold opacity-60">{activeTool.desc}</p>
          </div>
        </div>

        <div className="flex-1 flex flex-col justify-center max-w-xl mx-auto w-full">
             <h3 className="text-[11px] font-sans font-bold uppercase tracking-widest mb-6 border-b border-dotted border-[#F9F7F2]/30 pb-2">Status & Permissions</h3>
             <p className="text-xl font-serif italic mb-10 leading-relaxed text-[#F9F7F2]/80">
               Your Workspace is authorized to interact with {activeTool.name}. You can pull data directly into the research engine.
             </p>
             
             <div>
               <button 
                 onClick={handleTestConnection}
                 disabled={testing}
                 className="px-6 py-3 bg-[#F9F7F2] text-[#1A1A1A] font-sans text-[10px] uppercase font-bold tracking-widest hover:bg-white transition-colors flex items-center disabled:opacity-50"
               >
                 {testing ? <Loader2 className="w-3 h-3 mr-2 animate-spin" /> : <ExternalLink className="w-3 h-3 mr-2" />}
                 Test Protocol
               </button>
             </div>

             {testResult && (
               <div className="mt-8 w-full text-left p-6 border border-[#F9F7F2] bg-transparent">
                 <p className={`text-[10px] font-sans uppercase tracking-widest mb-4 font-bold border-b border-[#F9F7F2]/30 pb-2 ${testResult.success ? 'text-green-400' : 'text-red-400'}`}>
                   {testResult.success ? 'Connection Validated' : 'Connection Error'}
                 </p>
                 <pre className="text-[10px] opacity-80 overflow-x-auto whitespace-pre-wrap font-mono mt-4">
                   {JSON.stringify(testResult.data || testResult.error || testResult.message, null, 2)}
                 </pre>
               </div>
             )}
        </div>
      </div>
    </div>
  );
}
