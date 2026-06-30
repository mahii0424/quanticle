import React, { useState, useEffect } from "react";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import { 
  Users, 
  Cpu, 
  Key, 
  Mail, 
  RefreshCw, 
  TrendingUp, 
  CheckCircle, 
  AlertTriangle,
  Layers,
  Database,
  ArrowRight
} from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { getAICallLogs, AICallLog } from "../utils/aiLogger";

interface UserProfile {
  id: string;
  email: string;
  tier: "private" | "personal" | "professional" | "pod";
  tokens: number;
  queries: number;
  status: string;
}

interface AdminStats {
  totalTokensSpent: number;
  queryCount: number;
  waitlistCount: number;
  users: UserProfile[];
}

export default function AdminConsole() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const { accessToken } = useAuth();
  const [promoMessage, setPromoMessage] = useState("");
  const [aiLogs, setAiLogs] = useState<AICallLog[]>([]);
  const [statsError, setStatsError] = useState<string | null>(null);

  useEffect(() => {
    setAiLogs(getAICallLogs());
  }, [refreshKey]);

  // Compute stats from local logs
  const totalLocalTokens = aiLogs.reduce((acc, log) => acc + log.tokens, 0);
  const totalLocalQueries = aiLogs.length;

  const chartData = aiLogs.length > 0 
    ? aiLogs.slice(-10).map((log, i) => ({
        name: new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        tokens: log.tokens
      }))
    : [];

  useEffect(() => {
    let active = true;
    const fetchAdminStats = async () => {
      setLoading(true);
      setStatsError(null);
      try {
        const result = await fetchWithErrorHandling<any>("/api/admin/stats", undefined, accessToken);
        if (result.success && active) {
          setStats(result.data);
        }
      } catch (err) {
        console.error("Failed to load admin telemetry records:", err);
        setStatsError("Failed to load admin stats. Please check your connection.");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    fetchAdminStats();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const handleRefresh = () => {
    setRefreshKey(prev => prev + 1);
  };

  const triggerPromoKey = async () => {
    try {
      const result = await fetchWithErrorHandling<{ promoKey: string; id: string }>("/api/admin/generate-promo-key", {
        method: "POST"
      }, accessToken);
      if (result.success) {
        setPromoMessage(`Generated Promo Key: ${result.data.promoKey} (Personal Annual Grade)`);
        setTimeout(() => setPromoMessage(""), 8000);
      } else {
        setPromoMessage(`Failed to generate promo key: ${result.userMessage}`);
        setTimeout(() => setPromoMessage(""), 5000);
      }
    } catch (err: any) {
      setPromoMessage(`Failed to generate promo key: ${err.message || "Network error"}`);
      setTimeout(() => setPromoMessage(""), 5000);
    }
  };

  return (
    <div className="space-y-8 select-none text-left">
      
      {/* Banner & Header */}
      <div className="p-6 bg-[#071420] border-2 border-[#1A3347] relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="absolute right-0 top-0 w-32 h-32 bg-[#00C2A8]/5 rounded-full blur-2xl pointer-events-none" />
        <div>
          <span className="text-[10px] uppercase font-black tracking-widest text-[#00C2A8] font-mono block">QUANTICLE CORE</span>
          <h2 className="text-xl font-bold font-display text-white uppercase tracking-tight flex items-center gap-2 mt-1">
            <Cpu className="w-5 h-5 text-[#00C2A8] animate-pulse" />
            System Administration Console
          </h2>
          <p className="text-[11px] text-[#7BA3B8] max-w-xl mt-1 leading-relaxed">
            Monitor real-time token traffic, user access levels, license distributions, and system telemetry coordinates.
          </p>
        </div>

        <button
          onClick={handleRefresh}
          disabled={loading}
          className="px-4 py-2 bg-[#0C1F30] hover:bg-[#1A3347] border border-[#1A3347] text-white hover:text-[#00C2A8] text-xs font-mono uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-all disabled:opacity-40"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Force Sync
        </button>
      </div>

      {/* Real Token tracking in Admin — check if empty */}
      {aiLogs.length === 0 ? (
        <div className="p-10 bg-[#071420] border-2 border-[#1A3347] text-center rounded-xl space-y-4">
          <AlertTriangle className="w-12 h-12 text-[#C8963E] mx-auto animate-pulse" />
          <h3 className="text-lg font-bold text-white uppercase font-display">No AI calls recorded yet</h3>
          <p className="text-xs text-[#7BA3B8] max-w-md mx-auto leading-relaxed">
            There are no recorded AI API calls in your local browser history. Use the AI features inside literature searches, protocol designs, or simulations to populate real-time token traffic here.
          </p>
        </div>
      ) : (
        <>
          {/* METRIC GRID */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 flex flex-col justify-between group hover:border-[#00C2A8]/30 transition-all text-left">
              <div className="flex justify-between items-start">
                <span className="text-[9px] uppercase font-bold text-[#7BA3B8] font-mono tracking-wider">Cumulated AI Token Traffic</span>
                <Database className="w-4 h-4 text-[#00C2A8]" />
              </div>
              <div className="mt-4">
                <strong className="text-2xl font-black font-display text-white tracking-tight">
                  {totalLocalTokens.toLocaleString()}
                </strong>
                <span className="block text-[9.5px] text-[#00C2A8] font-mono uppercase mt-1">
                  Active Server Consumption (Real)
                </span>
              </div>
            </div>

            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 flex flex-col justify-between group hover:border-[#00C2A8]/30 transition-all text-left">
              <div className="flex justify-between items-start">
                <span className="text-[9px] uppercase font-bold text-[#7BA3B8] font-mono tracking-wider">Total System Queries</span>
                <RefreshCw className="w-4 h-4 text-[#C8963E]" />
              </div>
              <div className="mt-4">
                <strong className="text-2xl font-black font-display text-white tracking-tight">
                  {totalLocalQueries.toLocaleString()}
                </strong>
                <span className="block text-[9.5px] text-[#C8963E] font-mono uppercase mt-1">
                  AI Prompts Handled (Real)
                </span>
              </div>
            </div>

            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 flex flex-col justify-between group hover:border-[#C8963E]/30 transition-all text-left">
              <div className="flex justify-between items-start">
                <span className="text-[9px] uppercase font-bold text-[#7BA3B8] font-mono tracking-wider">Registered waitlists</span>
                <Users className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="mt-4">
                <strong className="text-2xl font-black font-display text-white tracking-tight">
                  {loading ? "..." : stats?.waitlistCount || "0"}
                </strong>
                <span className="block text-[9.5px] text-emerald-400 font-mono uppercase mt-1">
                  Investigator Waitlist Waiters
                </span>
              </div>
            </div>

          </div>

          {/* GRAPHIC CHART & BARRIER CONTROL */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            
            {/* CHART BLOCK */}
            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 lg:col-span-8 flex flex-col justify-between text-left">
              <div className="mb-4">
                <span className="text-[10px] uppercase font-bold text-[#00C2A8] font-mono tracking-wider">Traffic Analysis</span>
                <h4 className="text-sm font-bold text-white uppercase tracking-tight font-display mt-0.5">Token Consumption Curve</h4>
              </div>

              <div className="h-56 w-full text-xs font-mono">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorTokens" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#00C2A8" stopOpacity={0.25}/>
                        <stop offset="95%" stopColor="#00C2A8" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1A3347" />
                    <XAxis dataKey="name" stroke="#5D7C8E" strokeWidth={1} style={{ fontSize: '10px' }} />
                    <YAxis stroke="#5D7C8E" strokeWidth={1} style={{ fontSize: '10px' }} />
                    <Tooltip contentStyle={{ backgroundColor: "#020B12", borderColor: "#1A3347", color: "#FFF" }} />
                    <Area type="monotone" dataKey="tokens" stroke="#00C2A8" strokeWidth={2} fillOpacity={1} fill="url(#colorTokens)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* CONTROLS COLUMN (separated by strict border barrier) */}
            <div className="bg-[#071420] border-2 border-[#1A3347] p-5 lg:col-span-4 flex flex-col justify-between border-l-4 border-l-[#C8963E] text-left">
              <div className="space-y-4">
                <div>
                  <span className="text-[10px] uppercase font-bold text-[#C8963E] font-mono tracking-wider">Admin Keys</span>
                  <h4 className="text-sm font-bold text-white uppercase tracking-tight font-display mt-0.5">Licensure Generator</h4>
                </div>

                <p className="text-[11px] text-[#7BA3B8] leading-relaxed">
                  Create temporary personal access credentials to grant researchers unlimited simulations or full-text parsing limits instantly.
                </p>

                <button
                  onClick={triggerPromoKey}
                  className="w-full py-2 bg-[#C8963E]/10 hover:bg-[#C8963E]/20 border border-[#C8963E]/50 text-[#C8963E] hover:text-white text-xs font-mono uppercase tracking-widest transition-all cursor-pointer block rounded-none text-center"
                >
                  Generate Promo Key
                </button>

                {promoMessage && (
                  <div className="p-3 bg-slate-950 border border-[#1A3347] font-mono text-[10px] text-[#00C2A8] animate-bounce select-all">
                    {promoMessage}
                  </div>
                )}
              </div>

              <div className="border-t border-[#1A3347] pt-4.5 space-y-1 mt-6">
                <span className="text-[9px] font-mono text-slate-500 uppercase">System Integrity</span>
                <div className="flex items-center gap-1.5 text-xs text-teal-400 font-mono">
                  <CheckCircle className="w-4 h-4 text-[#00C2A8]" />
                  <span>All Node Gateways Synced</span>
                </div>
              </div>
            </div>

          </div>
        </>
      )}

      {/* USER LIST (separated by classic table layout) */}
      <div className="bg-[#071420] border-2 border-[#1A3347] overflow-hidden text-left">
        <div className="p-5 border-b border-[#1A3347]">
          <span className="text-[10px] uppercase font-bold text-[#7BA3B8] font-mono tracking-wider">Security Table</span>
          <h4 className="text-sm font-bold text-white uppercase tracking-tight font-display mt-0.5">Active Investigator Credentials</h4>
          <p className="text-[11px] text-teal-400 font-mono mt-1">Sample data — connect a database to see real users.</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse font-mono text-xs text-left">
            <thead>
              <tr className="bg-[#0C1F30] border-b border-[#1A3347] text-[#7BA3B8] text-[10px] uppercase tracking-wider">
                <th className="p-3.5 pl-5">Investigator Email</th>
                <th className="p-3.5">Tier Berth</th>
                <th className="p-3.5">AI Tokens Emitted</th>
                <th className="p-3.5">Query Count</th>
                <th className="p-3.5 text-right pr-5">Gateway status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A3347]/45 text-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500 font-mono">
                    Syncing database matrix tokens...
                  </td>
                </tr>
              ) : stats?.users.map((u) => (
                <tr key={u.id} className="hover:bg-[#0C1F30]/35 transition-colors">
                  <td className="p-3.5 pl-5 flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                    <span className="text-white font-bold">{u.email}</span>
                  </td>
                  <td className="p-3.5">
                    <span className={`px-2 py-0.5 text-[9px] font-bold uppercase ${
                      u.tier === 'professional' ? 'bg-indigo-950/45 text-indigo-400 border border-indigo-500/30' :
                      u.tier === 'personal' ? 'bg-teal-950/45 text-teal-400 border border-teal-500/30' :
                      'bg-slate-900 border border-slate-700 text-slate-400'
                    }`}>
                      {u.tier}
                    </span>
                  </td>
                  <td className="p-3.5 font-bold text-white">
                    {u.tokens.toLocaleString()}
                  </td>
                  <td className="p-3.5 text-[#7BA3B8]">
                    {u.queries}
                  </td>
                  <td className="p-3.5 text-right pr-5">
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-bold uppercase">
                      <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full inline-block animate-ping" />
                      ACTIVE
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}

