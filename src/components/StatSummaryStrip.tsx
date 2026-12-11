import React, { useMemo } from 'react';
import { Activity } from '../types/activity';
import { Sticker } from './Sticker';
import { getTodayDateString, shiftIsoDate } from '../utils/dates';
import { datesWithLoggedMinutes, isActivityOnDate, localDateString, loggedMinutesOnDate } from '../utils/workSessions';

/** Consecutive days with logged work or a completed task, ending today (or yesterday if today is still empty). */
function currentStreak(activities: Activity[], today: string): number {
  const completedDates = new Set(
    activities.flatMap((a) => (a.completedAt ? [localDateString(new Date(a.completedAt))] : []))
  );

  const loggedDates = datesWithLoggedMinutes(activities);

  const active = (date: string) => completedDates.has(date) || loggedDates.has(date);

  let date = active(today) ? today : shiftIsoDate(today, -1);
  let streak = 0;

  while (streak < 366 && active(date)) {
    streak++;
    date = shiftIsoDate(date, -1);
  }

  return streak;
}

interface StatSummaryStripProps {
  activities: Activity[];
  dailyGoalMinutes: number;
}

const StatSummaryStripComponent: React.FC<StatSummaryStripProps> = ({
  activities,
  dailyGoalMinutes,
}) => {
  const today = getTodayDateString();

  const { totalTasks, completedTasks, totalMinutesLogged, streak } = useMemo(() => {
    const todayActivities = activities.filter((a) => isActivityOnDate(a, today));

    return {
      totalTasks: todayActivities.length,
      completedTasks: todayActivities.filter((a) => a.status === 'completed').length,
      totalMinutesLogged: loggedMinutesOnDate(activities, today),
      streak: currentStreak(activities, today),
    };
  }, [activities, today]);

  const loggedHours = Math.floor(totalMinutesLogged / 60);
  const loggedRemMinutes = totalMinutesLogged % 60;

  const goalPercent = Math.min(100, Math.round((totalMinutesLogged / (dailyGoalMinutes || 360)) * 100));

  const focusLogged = `${loggedHours}h ${String(loggedRemMinutes).padStart(2, '0')}m`;
  const completionPercent = totalTasks > 0 ? `${Math.round((completedTasks / totalTasks) * 100)}%` : '';

  const goalBar = (
    <span className="block h-1.5 w-12 lg:w-14 xl:w-20 shrink-0 rounded-full overflow-hidden bg-slate-200">
      <span
        className="block h-full rounded-full bg-(--tile-fill) transition-all duration-500"
        style={{ width: `${goalPercent}%` }}
      />
    </span>
  );

  // Unified compact strip: one clean frame with subtle internal dividers instead of four loud boxes.
  const cell = 'flex items-center gap-2.5 px-3 py-2 lg:px-4 lg:py-2.5 min-w-0';
  const iconTile = 'stat-card-tile flex size-7 shrink-0 items-center justify-center rounded-[9px]';
  const body = 'min-w-0 flex-1 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-0.5 lg:gap-2';
  const label = 'text-[11px] lg:text-xs font-medium text-slate-500 truncate';
  const value = 'text-sm font-semibold leading-none tracking-tight text-slate-900 tabular-nums whitespace-nowrap';
  const unit = 'text-[11px] font-medium text-slate-400 tabular-nums whitespace-nowrap';

  return (
    <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 pt-2.5 md:pt-3">
      {/* Phones: all four stats on one line. */}
      <div className="stat-strip md:hidden h-9.5 px-3 flex items-center justify-between rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgb(0_0_0/0.03)] text-xs font-semibold text-slate-700 tabular-nums">
        <span className="flex items-center gap-1.5" title="Completed today">
          <Sticker name="check" className="size-4" />
          {completedTasks}/{totalTasks}
        </span>
        <span className="flex items-center gap-1.5" title="Focus logged today">
          <Sticker name="clock" className="size-4" />
          {focusLogged}
        </span>
        <span className="flex items-center gap-1.5" title="Daily target">
          <Sticker name="target" className="size-4" />
          {goalBar}
          {goalPercent}%
        </span>
        <span className="flex items-center gap-1.5" title="Streak">
          <Sticker name="flame" className="size-4" />
          {streak}d
        </span>
      </div>

      <div className="stat-strip hidden md:grid grid-cols-4 divide-x divide-slate-100 rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgb(0_0_0/0.03)]">
        <div className={cell}>
          <div className={`${iconTile} bg-(--tile-green-a)`}>
            <Sticker name="check" className="size-4.5 rotate-[8deg]" />
          </div>
          <div className={body}>
            <span className={label}>Completion</span>
            <span className="flex items-baseline gap-1">
              <span className={value}>
                {completedTasks}/{totalTasks}
              </span>
              {completionPercent && <span className={unit}>{completionPercent}</span>}
            </span>
          </div>
        </div>

        <div className={cell}>
          <div className={`${iconTile} bg-(--tile-blue-a)`}>
            <Sticker name="clock" className="size-4.5 -rotate-[8deg]" />
          </div>
          <div className={body}>
            <span className={label}>Focus Logged</span>
            <span className={value}>{focusLogged}</span>
          </div>
        </div>

        <div className={cell}>
          <div className={`${iconTile} bg-(--tile-yellow-a)`}>
            <Sticker name="target" className="size-4.5 rotate-[10deg]" />
          </div>
          <div className={body}>
            <span className={label}>Target</span>
            <span className="flex items-center gap-2">
              <span className={value}>{goalPercent}%</span>
              {goalBar}
            </span>
          </div>
        </div>

        <div className={cell}>
          <div className={`${iconTile} bg-(--tile-pink-a)`}>
            <Sticker name="flame" className="size-4.5 -rotate-[6deg]" />
          </div>
          <div className={body}>
            <span className={label}>Streak</span>
            <span className="flex items-baseline gap-1">
              <span className={value}>{streak}</span>
              <span className={unit}>{streak === 1 ? 'day' : 'days'}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const StatSummaryStrip = React.memo(StatSummaryStripComponent);
