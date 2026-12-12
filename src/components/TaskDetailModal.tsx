import React, { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { X, Pencil, CalendarDays, Clock, Timer, CheckCircle2, Circle } from "lucide-react";
import { Activity, CATEGORIES, PRIORITY_CONFIG, STATUS_COLUMNS } from "../types/activity";
import { formatMinutes, parseLocalDate } from "../utils/workSessions";

interface TaskDetailModalProps {
  activity: Activity;
  /** Saves edited notes on explicit save or edit and checklist ticks (immediately). */
  onSave: (activity: Activity) => void;
  onClose: () => void;
  /** Open the full edit form instead, with the latest saved notes. */
  onEdit: (activity: Activity) => void;
}

function formatDate(date: string): string {
  return parseLocalDate(date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number);

  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function Detail({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 min-w-0" title={label}>
      <Icon className="size-3.5 shrink-0 text-slate-400" aria-label={label} />
      <span className="truncate">{children}</span>
    </div>
  );
}

const iconButton =
  "flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 outline-hidden hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-slate-400 transition-colors";

/** Quick view of a task. Notes and checklist ticks can be edited here; everything else opens the full form. */
export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({ activity, onSave, onClose, onEdit }) => {
  const [draftNotes, setNotes] = useState<string | null>(null);
  const notes = draftNotes ?? activity.description ?? "";
  const dirty = notes.trim() !== (activity.description ?? "").trim();
  const category = CATEGORIES[activity.category];
  const priority = PRIORITY_CONFIG[activity.priority];
  const status = STATUS_COLUMNS.find((c) => c.id === activity.status);
  const doneCount = activity.subtasks.filter((s) => s.completed).length;

  const saveNotes = (): Activity => {
    const trimmed = notes.trim();

    if (!dirty) return activity;
    const updated = { ...activity, description: trimmed || undefined };
    onSave(updated);

    return updated;
  };

  const toggleSubtask = (id: string) => {
    onSave({
      ...activity,
      subtasks: activity.subtasks.map((s) => (s.id === id ? { ...s, completed: !s.completed } : s)),
    });
  };

  const close = () => {
    saveNotes();
    onClose();
  };

  const dismiss = React.useCallback(() => {
    if (!dirty || window.confirm("Discard unsaved changes?")) onClose();
  }, [dirty, onClose]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.repeat) dismiss();
    };

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [dismiss]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[92vh] sm:max-h-[85vh] flex flex-col pop-shadow border border-slate-200 overflow-hidden animate-in slide-in-from-bottom-5 sm:zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-detail-title"
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-12 h-1.5 bg-slate-300 rounded-full" />
        </div>

        <div className="px-5 sm:px-6 pt-4 sm:pt-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[7px]"
                style={{ backgroundColor: category.lightBg, color: category.textColor }}
              >
                <span className="size-1.5 rounded-full" style={{ backgroundColor: category.color }} />
                {category.label}
              </span>
              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[7px] bg-slate-100 ${priority.textColor}`}>
                <span className="size-1.5 rounded-full" style={{ backgroundColor: priority.dotColor }} />
                {priority.label}
              </span>
              {status && <span className="px-1.5 py-0.5 rounded-[7px] bg-slate-100 text-slate-600">{status.title}</span>}
            </div>
            <div className="flex items-center gap-0.5 -mr-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onEdit(saveNotes());
                }}
                className={iconButton}
                aria-label="Edit activity"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button type="button" onClick={dismiss} className={iconButton} aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <h3
            id="task-detail-title"
            className={`mt-2 text-lg font-semibold leading-snug ${
              activity.status === "completed" ? "text-slate-500 line-through" : "text-slate-900"
            }`}
          >
            {activity.title}
          </h3>

          {/* Two quiet rows of details, so the notes below get the space. */}
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-600 font-mono tabular-nums">
            <Detail icon={CalendarDays} label="Dates">
              {formatDate(activity.date)}
              {activity.deadline && <span className="text-slate-400"> → </span>}
              {activity.deadline && formatDate(activity.deadline)}
            </Detail>
            <Detail icon={Clock} label="Scheduled time">
              {activity.scheduledTime ? formatTime(activity.scheduledTime) : <span className="text-slate-400">No time set</span>}
            </Detail>
            <Detail icon={Timer} label="Time logged">
              {formatMinutes(activity.actualMinutes)}
              {activity.estimatedMinutes > 0 && (
                <span className="text-slate-400"> of {formatMinutes(activity.estimatedMinutes)}</span>
              )}
            </Detail>
          </div>
        </div>

        {activity.subtasks.length > 0 && (
          <div className="px-5 sm:px-6 pt-4 mt-4 border-t border-slate-100">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Checklist</span>
              <span className="text-[11px] font-mono font-medium text-slate-400 tabular-nums">
                {doneCount}/{activity.subtasks.length} done
              </span>
            </div>
            <ul className="-mx-2 max-h-44 overflow-y-auto scrollbar-slim">
              {activity.subtasks.map((sub) => (
                <li key={sub.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={sub.completed}
                    onClick={() => toggleSubtask(sub.id)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2 min-h-9 text-left hover:bg-slate-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-slate-400 transition-colors"
                  >
                    {sub.completed ? (
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Circle className="size-4 shrink-0 text-slate-300" />
                    )}
                    <span className={`min-w-0 truncate text-sm ${sub.completed ? "text-slate-400 line-through" : "text-slate-800"}`}>
                      {sub.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className={`flex-1 min-h-0 flex flex-col px-5 sm:px-6 pt-4 pb-5 ${activity.subtasks.length > 0 ? "mt-3" : "mt-4"} border-t border-slate-100`}>
          <label htmlFor="task-detail-notes" className="mb-2 text-xs font-semibold text-slate-700">
            Notes
          </label>
          <textarea
            id="task-detail-notes"
            placeholder="Context, requirements, links or outcomes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={`flex-1 block w-full ${activity.subtasks.length > 0 ? "min-h-36" : "min-h-60"} resize-none scrollbar-slim px-4 py-3 rounded-xl bg-page border border-slate-300 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-slate-300 focus:outline-hidden focus:shadow-sm transition-[background-color,border-color,box-shadow]`}
          />
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={close}
              className="btn-ink h-9 px-5 text-sm font-medium rounded-xl"
            >
              {dirty ? "Save notes" : "Done"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
