import React from 'react';

interface Props {
  activityByDate: Record<string, { count: number; xp: number }>;
  compact?: boolean;
  weeks?: number;
}

export default function ActivityHeatmap({ activityByDate, compact = false, weeks = 12 }: Props) {
  if (!activityByDate || Object.keys(activityByDate).length === 0) {
    return (
      <div className="text-[10px] text-gray-500 font-mono py-4 text-center">
        No activity recorded yet. Start using Quanticle to build your heatmap.
      </div>
    );
  }

  // Generate the last N weeks of dates
  const today = new Date();
  const dates: string[] = [];
  const daysToShow = weeks * 7;
  for (let i = daysToShow - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    dates.push(d.toISOString().split('T')[0]);
  }

  // Group dates into weeks
  const weeks_data: string[][] = [];
  let currentWeek: string[] = [];
  dates.forEach((date) => {
    const dayOfWeek = new Date(date).getDay();
    if (dayOfWeek === 0 && currentWeek.length > 0) {
      weeks_data.push(currentWeek);
      currentWeek = [];
    }
    currentWeek.push(date);
  });
  if (currentWeek.length > 0) weeks_data.push(currentWeek);

  // Color intensity based on activity count
  const maxCount = Math.max(1, ...Object.values(activityByDate).map(v => v.count));
  const getColor = (count: number): string => {
    if (count === 0) return '#0a0e27';
    const intensity = count / maxCount;
    if (intensity > 0.75) return '#00C2A8';
    if (intensity > 0.5) return '#00a88f';
    if (intensity > 0.25) return '#007a6a';
    return '#004d42';
  };

  const dayLabels = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

  return (
    <div className={`${compact ? 'overflow-x-auto' : ''}`}>
      <div className="flex gap-0.5">
        {/* Day labels */}
        <div className="flex flex-col gap-0.5 mr-1">
          {dayLabels.map((label, i) => (
            <div key={i} className="h-2.5 flex items-center">
              {label && <span className="text-[6px] font-mono text-gray-600">{label}</span>}
            </div>
          ))}
        </div>
        {/* Heatmap grid */}
        <div className="flex gap-0.5">
          {weeks_data.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-0.5">
              {week.map((date) => {
                const activity = activityByDate[date];
                const count = activity?.count || 0;
                return (
                  <div
                    key={date}
                    className="w-2.5 h-2.5 rounded-sm"
                    style={{ backgroundColor: getColor(count) }}
                    title={`${date}: ${count} action${count === 1 ? '' : 's'}${activity ? `, ${activity.xp} XP` : ''}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-1 mt-1.5 justify-end">
        <span className="text-[7px] font-mono text-gray-600">Less</span>
        {[0, 0.25, 0.5, 0.75, 1].map((level) => (
          <div
            key={level}
            className="w-2 h-2 rounded-sm"
            style={{ backgroundColor: getColor(level * maxCount) }}
          />
        ))}
        <span className="text-[7px] font-mono text-gray-600">More</span>
      </div>

      {/* Summary */}
      {!compact && (
        <div className="mt-2 text-[9px] font-mono text-gray-500">
          {Object.keys(activityByDate).length} active days ·{' '}
          {Object.values(activityByDate).reduce((s, v) => s + v.xp, 0).toLocaleString()} total XP
        </div>
      )}
    </div>
  );
}
