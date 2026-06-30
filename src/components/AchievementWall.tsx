import React, { useState, useEffect } from 'react';
import { Trophy, Lock, Unlock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { fetchWithErrorHandling } from '../utils/fetchWithErrorHandling';

interface Achievement {
  achievement_id: string;
  icon: string;
  name: string;
  desc: string;
  xp: number;
  unlocked: boolean;
  unlocked_at?: string;
}

export default function AchievementWall() {
  const { accessToken } = useAuth();
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const result = await fetchWithErrorHandling<any[]>('/api/achievements', { method: 'GET' }, accessToken);
      if (result.success) {
        setAchievements(result.data || []);
      }
      setLoading(false);
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <div className="animate-pulse text-gray-500 text-sm">Loading achievements...</div>
      </div>
    );
  }

  const unlocked = achievements.filter(a => a.unlocked).sort((a, b) => new Date(b.unlocked_at || 0).getTime() - new Date(a.unlocked_at || 0).getTime());
  const locked = achievements.filter(a => !a.unlocked);
  const totalXp = unlocked.reduce((sum, a) => sum + (a.xp || 0), 0);
  const progress = achievements.length > 0 ? (unlocked.length / achievements.length) * 100 : 0;

  return (
    <div className="p-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Trophy className="w-6 h-6 text-amber-400" />
        <div>
          <h1 className="text-lg font-bold text-white">Achievements</h1>
          <p className="text-xs text-gray-500">{unlocked.length} of {achievements.length} unlocked · {totalXp} XP earned</p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-2 bg-[#1a1f3a] rounded-full mb-6">
        <div
          className="h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-full transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Unlocked */}
      {unlocked.length > 0 && (
        <div className="mb-8">
          <p className="text-[10px] font-mono text-amber-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
            <Unlock className="w-3 h-3" /> Unlocked
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {unlocked.map(a => (
              <div key={a.achievement_id} className="bg-[#1a1f3a] border border-amber-500/20 rounded-xl p-3 text-center hover:border-amber-400/40 transition-colors">
                <div className="text-3xl mb-2">{a.icon}</div>
                <p className="text-xs font-bold text-white">{a.name}</p>
                <p className="text-[10px] text-gray-500 mt-0.5 line-clamp-2">{a.desc}</p>
                <p className="text-[9px] text-amber-400 font-mono mt-1.5">+{a.xp || 0} XP</p>
                {a.unlocked_at && (
                  <p className="text-[9px] text-gray-600 mt-0.5">{new Date(a.unlocked_at).toLocaleDateString()}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Locked */}
      {locked.length > 0 && (
        <div>
          <p className="text-[10px] font-mono text-gray-600 uppercase tracking-widest mb-3 flex items-center gap-1.5">
            <Lock className="w-3 h-3" /> Locked
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {locked.map(a => (
              <div key={a.achievement_id} className="bg-[#0a0e27] border border-[#2a3050] rounded-xl p-3 text-center opacity-60">
                <div className="text-3xl mb-2 grayscale">{a.icon}</div>
                <p className="text-xs font-bold text-gray-500">{a.name}</p>
                <p className="text-[10px] text-gray-600 mt-0.5 line-clamp-2">{a.desc}</p>
                <p className="text-[9px] text-gray-600 font-mono mt-1.5">+{a.xp || 0} XP</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
