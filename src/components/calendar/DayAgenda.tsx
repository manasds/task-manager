'use client';

import { useRef, type TouchEvent } from 'react';
import { differenceInMinutes, format } from 'date-fns';
import { Clock, Plus } from 'lucide-react';
import { formatRange } from '@/lib/calendar/layout';
import { CALENDAR_TYPES, PRIORITY_LABELS } from '@/lib/calendar/theme';
import type { CalendarItem, UnscheduledItem } from '@/lib/calendar/types';

export interface DayAgendaProps {
  /** The selected day's blocks (planned + logged), already filtered. Any order. */
  items: CalendarItem[];
  /** Whether the day shown is today (controls the "Now" marker). */
  isToday: boolean;
  now: Date;
  unscheduled: UnscheduledItem[];
  addable: { id: string; title: string }[];
  activeActivityId?: string;
  onSelectItem: (item: CalendarItem, anchor: HTMLElement) => void;
  /** Give an unscheduled task a time ('HH:MM') on this day. */
  onSchedule: (activityId: string, time: string) => void;
  onAddToDay: (activityId: string) => void;
  onOpenItem: (activityId: string) => void;
  /** Create a new task on this day. */
  onCreate: () => void;
  /** Swipe left / right to change day. */
  onPrevDay: () => void;
  onNextDay: () => void;
}

const NOW_COLOR = 'var(--now)';
const QUICK_TIMES = ['09:00', '13:00', '16:00'];

const TIME_BUTTON_CLASS =
  'inline-flex h-9 min-w-16 items-center justify-center rounded-xl bg-slate-100 px-3 font-mono text-[13px] font-medium tabular-nums text-slate-800 active:bg-slate-200';

function AgendaRow({
  item,
  focusing,
  onSelect,
}: {
  item: CalendarItem;
  focusing: boolean;
  onSelect: DayAgendaProps['onSelectItem'];
}) {
  const theme = CALENDAR_TYPES[item.type];
  const logged = item.kind === 'logged';
  const minutes = (logged ? item.minutes : undefined) ?? differenceInMinutes(item.end, item.start);
  const range = formatRange(item.start, item.end);

  const cardStyle: React.CSSProperties = logged
    ? { background: theme.fillSoft, border: `1.5px dashed ${theme.border}` }
    : { background: theme.fill, boxShadow: focusing ? 'inset 0 0 0 2px var(--cat-build)' : undefined };

  return (
    <button
      type="button"
      onClick={(e) => onSelect(item, e.currentTarget)}
      aria-label={`${item.title}, ${range}, ${logged ? 'logged' : 'planned'}${item.completed ? ', done' : ''}`}
      className={`flex min-h-14 w-full gap-3 rounded-xl px-2 py-2 text-left outline-none hover:bg-slate-50 active:bg-slate-50 focus-visible:ring-2 focus-visible:ring-slate-400 ${
        item.completed ? 'opacity-60' : ''
      }`}
    >
      <span className="w-12 shrink-0">
        <span className="block font-mono text-[13px] font-medium tabular-nums text-slate-900">{format(item.start, 'HH:mm')}</span>
        <span className="block font-mono text-xs tabular-nums text-slate-400">{format(item.end, 'HH:mm')}</span>
      </span>
      <span className="block min-w-0 flex-1 rounded-[14px] px-3 py-2" style={cardStyle}>
        <span
          className={`block truncate text-[14px] font-medium ${item.completed ? 'line-through' : ''}`}
          style={{ color: theme.text }}
        >
          {item.title}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px]" style={{ color: theme.textMuted }}>
          {logged ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" aria-hidden />
              Logged {minutes} min
            </span>
          ) : (
            <span>
              {minutes} min · {PRIORITY_LABELS[item.priority]}
            </span>
          )}
          {item.checklist && (
            <span>
              · {item.checklist.done}/{item.checklist.total}
            </span>
          )}
          {focusing && (
            <span className="rounded-full bg-indigo-50 px-2 text-[11px] font-medium text-indigo-700">Focusing</span>
          )}
        </span>
      </span>
    </button>
  );
}

function NowMarker({ now }: { now: Date }) {
  return (
    <div className="flex items-center gap-3 px-2 py-1" role="separator" aria-label={`Now, ${format(now, 'HH:mm')}`}>
      <span className="flex w-12 shrink-0">
        <span className="rounded-[7px] px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-white" style={{ background: NOW_COLOR }}>
          {format(now, 'HH:mm')}
        </span>
      </span>
      <span className="relative h-[2px] flex-1" style={{ background: NOW_COLOR }}>
        <span
          className="absolute left-0 top-1/2 size-[9px] -translate-y-1/2 rounded-full"
          style={{ background: NOW_COLOR }}
        />
      </span>
    </div>
  );
}

function UnscheduledCard({
  item,
  onSchedule,
  onOpenItem,
}: {
  item: UnscheduledItem;
  onSchedule: DayAgendaProps['onSchedule'];
  onOpenItem: DayAgendaProps['onOpenItem'];
}) {
  const theme = CALENDAR_TYPES[item.type];

  return (
    <li className="space-y-2.5 rounded-[14px] border border-slate-200 p-3">
      <button
        type="button"
        onClick={() => onOpenItem(item.id)}
        className="block w-full rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
      >
        <span className="flex items-center gap-2">
          <span className="size-2 shrink-0 rounded-sm" style={{ background: theme.dot }} aria-hidden />
          <span
            className={`min-w-0 flex-1 truncate text-[14px] font-medium text-slate-900 ${
              item.completed ? 'line-through opacity-60' : ''
            }`}
          >
            {item.title}
          </span>
        </span>
        <span className="mt-0.5 block pl-4 font-mono text-[11px] text-slate-500">
          {item.durationMinutes} min · {PRIORITY_LABELS[item.priority]}
        </span>
      </button>
      {!item.completed && (
        <div>
          <p className="mb-1.5 text-[12px] text-slate-500">Schedule at</p>
          <div className="flex gap-2">
            {QUICK_TIMES.map((time) => (
              <button
                key={time}
                type="button"
                onClick={() => onSchedule(item.id, time)}
                aria-label={`Schedule ${item.title} at ${time}`}
                className={TIME_BUTTON_CLASS}
              >
                {time}
              </button>
            ))}
            <label className={`relative overflow-hidden focus-within:ring-2 focus-within:ring-slate-400 ${TIME_BUTTON_CLASS}`}>
              Other…
              <input
                type="time"
                step={1800}
                aria-label={`Pick a time for ${item.title}`}
                className="absolute inset-0 h-full w-full opacity-0"
                onChange={(e) => {
                  const value = e.currentTarget.value;

                  if (!value) return;
                  onSchedule(item.id, value.slice(0, 5));
                  e.currentTarget.value = '';
                }}
              />
            </label>
          </div>
        </div>
      )}
    </li>
  );
}

export function DayAgenda({
  items,
  isToday,
  now,
  unscheduled,
  addable,
  activeActivityId,
  onSelectItem,
  onSchedule,
  onAddToDay,
  onOpenItem,
  onCreate,
  onPrevDay,
  onNextDay,
}: DayAgendaProps) {
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const sorted = [...items].sort(
    (a, b) => a.start.getTime() - b.start.getTime() || Number(a.kind === 'logged') - Number(b.kind === 'logged'),
  );

  const nowIndex = isToday ? sorted.findIndex((item) => item.start.getTime() > now.getTime()) : -1;
  const nowAt = isToday ? (nowIndex === -1 ? sorted.length : nowIndex) : -1;

  const isFormField = (target: EventTarget) => target instanceof Element && target.closest('select, input') !== null;

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    touchStart.current = touch && !isFormField(e.target) ? { x: touch.clientX, y: touch.clientY } : null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    const touch = e.changedTouches[0];
    touchStart.current = null;

    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      if (dx < 0) onNextDay();
      else onPrevDay();
    }
  };

  const rows: React.ReactNode[] = [];
  sorted.forEach((item, i) => {
    if (i === nowAt) rows.push(<NowMarker key="now" now={now} />);
    rows.push(
      <AgendaRow
        key={item.id}
        item={item}
        focusing={item.kind === 'planned' && activeActivityId === item.activityId}
        onSelect={onSelectItem}
      />,
    );
  });

  if (nowAt === sorted.length) rows.push(<NowMarker key="now" now={now} />);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-white" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
      <div className="px-3 py-3">
        {/* Keeps Unscheduled well below the schedule on light days. */}
        <section aria-label="Schedule" className="flex min-h-[40dvh] flex-col gap-1">
          {rows}
          {sorted.length === 0 && (
            <div className="my-auto flex flex-col items-center gap-3 py-6 text-center">
              <p className="text-[13px] text-slate-500">Nothing scheduled on this day.</p>
              <button
                type="button"
                onClick={onCreate}
                className="btn-paper inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-medium"
              >
                <Plus className="size-4" aria-hidden />
                Add task
              </button>
            </div>
          )}
          {sorted.length > 0 && (
            <button
              type="button"
              onClick={onCreate}
              className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-slate-200 text-[13px] font-medium text-slate-500 active:bg-slate-50"
            >
              <Plus className="size-4" aria-hidden />
              Add task
            </button>
          )}
        </section>

        <section aria-label="Unscheduled" className="mt-5 border-t border-slate-100 pt-4">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-[14px] font-medium tracking-tight text-slate-900">Unscheduled</h2>
            <span className="rounded-full bg-slate-100 px-1.5 py-px font-mono text-[11px] font-medium text-slate-500">{unscheduled.length}</span>
            {addable.length > 0 && (
              <select
                aria-label="Add a task to this day"
                value=""
                onChange={(e) => {
                  if (e.target.value) onAddToDay(e.target.value);
                }}
                className="ml-auto h-9 max-w-[160px] rounded-xl border border-slate-300 bg-white px-2 text-[13px] font-medium text-slate-600"
              >
                <option value="">+ Add task</option>
                {addable.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                  </option>
                ))}
              </select>
            )}
          </div>
          {unscheduled.length === 0 ? (
            <p className="text-[13px] text-slate-500">Nothing unscheduled on this day.</p>
          ) : (
            <ul className="space-y-2">
              {unscheduled.map((item) => (
                <UnscheduledCard key={item.id} item={item} onSchedule={onSchedule} onOpenItem={onOpenItem} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
