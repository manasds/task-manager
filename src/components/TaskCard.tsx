import React from "react";
import { createPortal } from "react-dom";
import {
  Clock,
  CheckCircle2,
  Circle,
  Play,
  MoreVertical,
  Trash2,
  Edit3,
  ListChecks,
  GripVertical,
  ArrowRight,
  CalendarDays,
} from "lucide-react";
import {
  Activity,
  CATEGORIES,
  PRIORITY_CONFIG,
  ActivityStatus,
  STATUS_COLUMNS,
} from "../types/activity";
import { getTodayDateString } from "../utils/dates";
import { formatMinutes } from "../utils/workSessions";

interface TaskCardProps {
  activity: Activity;
  index: number;
  isDragging?: boolean;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, activityId: string) => void;
  onDragEnd: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragOverCard?: (e: React.DragEvent<HTMLDivElement>, index: number) => void;
  onToggleComplete: (activityId: string) => void;
  onStartFocus: (activity: Activity) => void;
  onEdit: (activity: Activity) => void;
  /** Open the read-only task view. */
  onView: (activity: Activity) => void;
  onDelete: (activityId: string) => void;
  onMoveToStatus?: (activityId: string, targetStatus: ActivityStatus) => void;
  isTimerActiveForTask?: boolean;
}

const PRIORITY_BARS: Record<Activity["priority"], number> = {
  low: 1,
  medium: 2,
  high: 3,
  urgent: 3,
};

const TaskCardBase: React.FC<TaskCardProps> = ({
  activity,
  index,
  isDragging,
  onDragStart,
  onDragEnd,
  onDragOverCard,
  onToggleComplete,
  onStartFocus,
  onEdit,
  onView,
  onDelete,
  onMoveToStatus,
  isTimerActiveForTask,
}) => {
  const [showMenu, setShowMenu] = React.useState(false);

  const [menuPos, setMenuPos] = React.useState<{
    top: number;
    left: number;
  } | null>(null);

  const menuRef = React.useRef<HTMLDivElement>(null);
  const menuButtonRef = React.useRef<HTMLButtonElement>(null);

  const categoryMeta = CATEGORIES[activity.category] || CATEGORIES.build;

  const priorityMeta =
    PRIORITY_CONFIG[activity.priority] || PRIORITY_CONFIG.medium;

  const isCompleted = activity.status === "completed";

  const isOverdue =
    !isCompleted &&
    !!activity.deadline &&
    activity.deadline < getTodayDateString();

  const shortCategory = categoryMeta.label.split(/[&/]/)[0].trim();

  const completedSubtasks = activity.subtasks.filter((s) => s.completed).length;
  const totalSubtasks = activity.subtasks.length;

  /** Shared look for the footer's date / checklist / time items. */
  const metaChip =
    "inline-flex shrink-0 items-center gap-1 text-[11px] font-medium leading-none";

  const hasTime = activity.actualMinutes > 0 || activity.estimatedMinutes > 0;
  const hasFooterMeta = Boolean(activity.deadline || totalSubtasks > 0 || hasTime);

  const loggedPercent =
    activity.actualMinutes > 0 && activity.estimatedMinutes > 0
      ? Math.min(100, Math.round((activity.actualMinutes / activity.estimatedMinutes) * 100))
      : 0;

  const priorityBars = PRIORITY_BARS[activity.priority] ?? 2;

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target;

      if (
        target instanceof Node &&
        (menuRef.current?.contains(target) ||
          menuButtonRef.current?.contains(target))
      )
        return;
      setShowMenu(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowMenu(false);
    };

    // The menu is fixed to the viewport, so close it rather than let it drift on scroll.
    const handleScrollOrResize = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target))
        return;
      setShowMenu(false);
    };

    if (showMenu) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
      window.addEventListener("scroll", handleScrollOrResize, true);
      window.addEventListener("resize", handleScrollOrResize);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [showMenu]);

  // Place the menu in the viewport: below the button, or above it when there is no room
  // (the mobile bottom nav covers the last ~80px), and never past the side edges.
  // Runs before paint, so a reopened menu never shows at its old position.
  React.useLayoutEffect(() => {
    if (!showMenu) return;
    const button = menuButtonRef.current;
    const menu = menuRef.current;

    if (!button || !menu) return;
    const rect = button.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = menu;
    const gap = 4;
    const edge = 8;

    const bottomLimit =
      window.innerHeight - (window.innerWidth < 768 ? 80 : edge);

    const fitsBelow = rect.bottom + gap + height <= bottomLimit;

    const top =
      fitsBelow || rect.top - gap - height < edge
        ? Math.min(rect.bottom + gap, Math.max(edge, bottomLimit - height))
        : rect.top - gap - height;

    const left = Math.min(
      Math.max(rect.right - width, edge),
      window.innerWidth - width - edge,
    );

    setMenuPos({ top, left });
  }, [showMenu]);

  const handleCheckboxClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleComplete(activity.id);
  };

  const handleStartTimer = (e: React.MouseEvent) => {
    e.stopPropagation();
    onStartFocus(activity);
  };

  // Determine next status for 1-tap mobile advancement
  const currentStatusIdx = STATUS_COLUMNS.findIndex(
    (c) => c.id === activity.status,
  );

  const nextStatus =
    activity.status === "backlog" || activity.status === "in_progress"
      ? STATUS_COLUMNS[currentStatusIdx + 1]
      : null;

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, activity.id)}
      onDragEnd={onDragEnd}
      onDragOver={(e) => {
        if (onDragOverCard) {
          e.preventDefault();
          onDragOverCard(e, index);
        }
      }}
      // The whole card opens the detail view; its buttons and menu keep their own actions.
      onClick={(e) => {
        if (e.target instanceof Element && e.target.closest("button, a, input, [role='menu']")) return;
        onView(activity);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) onView(activity);
      }}
      tabIndex={0}
      data-timer-active={isTimerActiveForTask || undefined}
      data-dragging={isDragging || undefined}
      className={`task-card group relative overflow-hidden box-border bg-white rounded-2xl border card-lift cursor-pointer outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500/40 transition-[color,background-color,border-color,box-shadow,opacity,filter] duration-200 select-none touch-manipulation ${
        isDragging
          ? "opacity-40 scale-[0.98] border-indigo-400"
          : isTimerActiveForTask
            ? "border-slate-900 ring-[3px] ring-slate-400/20"
            : isCompleted
              ? "task-card-done border-slate-200/80 opacity-75 saturate-50 hover:opacity-100 hover:saturate-100 focus-within:opacity-100"
              : "border-slate-200 hover:border-slate-300"
      }`}
    >
      <div className="p-3.5 space-y-2.5">
        {/* Top Header: Category chip and priority signal */}
        <div className="flex items-center justify-between gap-1.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-flex items-center gap-1.5 min-w-0 rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-none"
              style={{
                backgroundColor: categoryMeta.lightBg,
                borderColor: categoryMeta.borderColor,
                color: categoryMeta.textColor,
              }}
              title={categoryMeta.label}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: categoryMeta.color }}
              />
              <span className="truncate">{shortCategory}</span>
            </span>
            <span
              className={`task-card-priority inline-flex items-center gap-1 shrink-0 text-[11px] font-medium ${priorityMeta.textColor}`}
            >
              <span className="inline-flex items-end gap-[1.5px] h-[9px]" aria-hidden="true">
                {[1, 2, 3].map((bar) => (
                  <span
                    key={bar}
                    className={`w-[2px] rounded-[1px] ${
                      bar === 1 ? "h-[3.5px]" : bar === 2 ? "h-[6px]" : "h-[9px]"
                    } ${bar <= priorityBars ? "bg-current" : "bg-current opacity-20"}`}
                  />
                ))}
              </span>
              {priorityMeta.label}
            </span>
          </div>

          <div className="flex items-center shrink-0">
            <span className="hidden sm:inline-flex text-slate-300 opacity-0 group-hover:opacity-100 cursor-grab active:cursor-grabbing p-0.5 transition-opacity">
              <GripVertical className="w-3.5 h-3.5" />
            </span>
            <div className="relative">
              <button
                ref={menuButtonRef}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowMenu(!showMenu);
                }}
                className={`size-7 max-sm:size-11 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-[color,background-color,opacity] ${
                  showMenu ? "opacity-100" : "sm:opacity-40 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                }`}
                aria-label="Activity options"
                aria-haspopup="menu"
                aria-expanded={showMenu}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {showMenu &&
                createPortal(
                  <div
                    ref={menuRef}
                    role="menu"
                    style={{
                      position: "fixed",
                      top: menuPos?.top ?? 0,
                      left: menuPos?.left ?? 0,
                      visibility: menuPos ? "visible" : "hidden",
                    }}
                    className="w-48 bg-white border border-slate-200 rounded-2xl pop-shadow z-50 py-1 text-xs overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowMenu(false);
                        onEdit(activity);
                      }}
                      className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-slate-700 hover:bg-slate-50 text-left min-h-10"
                    >
                      <Edit3 className="w-4 h-4 text-slate-500" />
                      <span>Edit Activity</span>
                    </button>

                    {/* Quick status change buttons */}
                    {onMoveToStatus && (
                      <>
                        <div className="border-t border-slate-100 my-1" />
                        {STATUS_COLUMNS.map((col) => {
                          if (col.id === activity.status) return null;

                          return (
                            <button
                              key={col.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowMenu(false);
                                onMoveToStatus(activity.id, col.id);
                              }}
                              className="flex items-center gap-2 w-full px-3.5 py-2 text-slate-700 hover:bg-slate-50 text-left min-h-9.5"
                            >
                              <ArrowRight className="w-3.5 h-3.5 text-indigo-500" />
                              <span>
                                Move to {col.title.split(/[&/]/)[0].trim()}
                              </span>
                            </button>
                          );
                        })}
                      </>
                    )}

                    <div className="border-t border-slate-100 my-1" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowMenu(false);
                        onDelete(activity.id);
                      }}
                      className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-rose-600 hover:bg-rose-50 text-left min-h-10"
                    >
                      <Trash2 className="w-4 h-4 text-rose-500" />
                      <span>Delete Activity</span>
                    </button>
                  </div>,
                  document.body,
                )}
            </div>
          </div>
        </div>

        {/* Task Title & Checkbox */}
        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={handleCheckboxClick}
            className="mt-0.5 size-5 max-sm:size-11 max-sm:-ml-2 max-sm:-mt-2 flex items-center justify-center text-slate-400 hover:text-emerald-600 transition-colors shrink-0"
            aria-label={isCompleted ? "Mark as incomplete" : "Mark as complete"}
          >
            {isCompleted ? (
              <CheckCircle2 className="size-4 text-emerald-600 fill-emerald-50" />
            ) : (
              <Circle className="size-4 hover:stroke-emerald-500" />
            )}
          </button>

          <div className="flex-1 min-w-0">
            <h4
              className={`task-card-title text-[15px] font-semibold tracking-[-0.01em] transition-colors leading-snug line-clamp-2 ${
                isCompleted
                  ? "text-slate-500 line-through"
                  : "text-slate-900"
              }`}
            >
              {activity.title}
            </h4>

            {activity.description && (
              <p className="text-xs line-clamp-2 mt-1 leading-relaxed text-slate-500">
                {activity.description}
              </p>
            )}
          </div>
        </div>

        {/* Footer: quiet metadata on the left, actions on the right */}
        <div
          className={`task-card-footer flex items-center gap-2 text-xs text-slate-500 ${
            hasFooterMeta
              ? "justify-between pt-2.5 border-t border-slate-100"
              : "justify-end"
          }`}
        >
          {hasFooterMeta && (
            <div className="flex flex-wrap items-center gap-3 min-w-0 font-mono tabular-nums">
              {activity.deadline && (
                <span
                  className={`${metaChip} ${
                    isOverdue
                      ? "rounded-md bg-rose-50 px-1.5 py-0.5 text-rose-600"
                      : "text-slate-600"
                  }`}
                  title={isOverdue ? "Past its deadline" : "Deadline"}
                >
                  <CalendarDays
                    className={`size-3 ${isOverdue ? "text-rose-500" : "text-slate-400"}`}
                    aria-hidden
                  />
                  {new Date(`${activity.deadline}T00:00:00`).toLocaleDateString(
                    undefined,
                    { day: "numeric", month: "short" },
                  )}
                </span>
              )}
              {totalSubtasks > 0 && (
                <span
                  className={`${metaChip} ${
                    completedSubtasks === totalSubtasks
                      ? "text-emerald-700"
                      : "text-slate-600"
                  }`}
                  title="Checklist progress"
                >
                  <ListChecks
                    className={`size-3 ${completedSubtasks === totalSubtasks ? "text-emerald-500" : "text-slate-400"}`}
                    aria-hidden
                  />
                  {completedSubtasks}/{totalSubtasks}
                </span>
              )}
              {hasTime && (
                <span
                  className={`${metaChip} text-slate-600`}
                  title={
                    activity.actualMinutes > 0 && activity.estimatedMinutes > 0
                      ? "Logged / estimated time"
                      : activity.actualMinutes > 0
                        ? "Total time across all days"
                        : "Estimated time"
                  }
                >
                  <Clock className="size-3 text-slate-400" aria-hidden />
                  {activity.actualMinutes > 0 && activity.estimatedMinutes > 0 ? (
                    <span>
                      {formatMinutes(activity.actualMinutes)}{" "}
                      <span className="text-slate-400 font-normal">
                        / {formatMinutes(activity.estimatedMinutes)}
                      </span>
                    </span>
                  ) : activity.actualMinutes > 0 ? (
                    formatMinutes(activity.actualMinutes)
                  ) : (
                    <span className="text-slate-500">
                      {formatMinutes(activity.estimatedMinutes)}
                    </span>
                  )}
                </span>
              )}
            </div>
          )}

          <div className="flex items-center gap-0.5 shrink-0">
            {nextStatus && onMoveToStatus && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveToStatus(activity.id, nextStatus.id);
                }}
                title={`Move to ${nextStatus.shortTitle}`}
                aria-label={`Move to ${nextStatus.shortTitle}`}
                className="sm:hidden size-9 flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleStartTimer}
              title={
                isTimerActiveForTask
                  ? "Focus session active"
                  : "Start focus timer on this activity"
              }
              aria-label={
                isTimerActiveForTask
                  ? "Focus session active"
                  : "Start focus timer"
              }
              className={`size-7 max-sm:size-9 rounded-full transition-[color,background-color,border-color,opacity] flex items-center justify-center ${
                isTimerActiveForTask
                  ? "btn-ink"
                  : isCompleted
                    ? "btn-paper opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
                    : "btn-paper opacity-70 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
              }`}
            >
              <Play className="w-3 h-3 fill-current translate-x-px" />
            </button>
          </div>
        </div>
      </div>
      {loggedPercent > 0 && !isCompleted && (
        <div
          className="task-card-progress absolute inset-x-0 bottom-0 h-[2px] bg-slate-900/[0.06] pointer-events-none"
          aria-hidden="true"
        >
          <span
            className="block h-full rounded-r-full transition-[width] duration-300"
            style={{
              width: `${loggedPercent}%`,
              backgroundColor: categoryMeta.color,
            }}
          />
        </div>
      )}
    </div>
  );
};

/** Memoized so App-level re-renders (toasts, modals) skip unchanged cards. */
export const TaskCard = React.memo(TaskCardBase);
