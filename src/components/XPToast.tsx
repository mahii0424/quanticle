import React from 'react';

interface Props {
  xpGained: number;
  newLevel: number;
  leveledUp: boolean;
  streakDays: number;
  streakBroken: boolean;
  onDismiss?: () => void;
}

export default function XPToast({ xpGained, newLevel, leveledUp, streakDays, streakBroken, onDismiss }: Props) {
  return (
    <div
      className="fixed bottom-24 right-4 z-50 flex flex-col gap-2 pointer-events-none"
      style={{ animation: 'xpSlideUp 3s ease forwards' }}
      onAnimationEnd={onDismiss}
    >
      <div className="bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-3 pointer-events-auto">
        <span className="text-xl">⚡</span>
        <div>
          <p className="font-bold text-sm">+{xpGained} XP</p>
          {streakBroken
            ? <p className="text-xs opacity-80">Streak reset — keep going!</p>
            : streakDays > 1
              ? <p className="text-xs opacity-80">🔥 {streakDays} day streak!</p>
              : null}
        </div>
      </div>
      {leveledUp && (
        <div className="bg-[#00C2A8] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-3 pointer-events-auto">
          <span className="text-xl">🎉</span>
          <p className="font-bold text-sm">Level {newLevel} Researcher!</p>
        </div>
      )}
    </div>
  );
}
