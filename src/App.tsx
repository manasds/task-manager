'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { z } from 'zod';
import { LANDING_LINKS } from './lib/site';
import { Activity, ActivityStatus, normalizeActivity, storedActivitySchema } from './types/activity';
import { CloudUser, DOCUMENT_SCHEMA_VERSION, FocusTimerSnapshot, PersistedDocument, tabToOpen } from './types/document';
import { getTodayDateString } from './utils/dates';
import { Navbar, ActiveTab } from './components/Navbar';
import { StatSummaryStrip } from './components/StatSummaryStrip';
import { BoardView } from './components/BoardView';
import { ByTypeView } from './components/ByTypeView';
import { FocusTimerBar } from './components/FocusTimerBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { UsefulShelfBadge } from './components/UsefulShelfBadge';
import { GuestSignInNudge, GuestTaskLimitModal } from './components/GuestSignInPrompt';
import { useSessionPersistence } from './hooks/useSessionPersistence';
import { applyRemoteActivities } from './utils/syncPolicy';
import { finishesTask, mergeTaskEdit, moveToStatus } from './utils/taskTransitions';
import { createWorkSession, formatMinutes, timerElapsedSeconds } from './utils/workSessions';
import { countGuestTasks, guestAtLimit, GUEST_TASK_LIMIT, shouldNudgeGuest } from './utils/guestLimits';

// Only one view and usually no modal is on screen, so these load on first use.
const CalendarView = dynamic(() => import('./components/calendar/CalendarView').then((m) => m.CalendarView), {
  ssr: false,
  loading: () => null,
});

const AnalyticsView = dynamic(() => import('./components/AnalyticsView').then((m) => m.AnalyticsView), {
  ssr: false,
  loading: () => null,
});

const TaskModal = dynamic(() => import('./components/TaskModal').then((m) => m.TaskModal), {
  ssr: false,
  loading: () => null,
});

const TaskDetailModal = dynamic(() => import('./components/TaskDetailModal').then((m) => m.TaskDetailModal), {
  ssr: false,
  loading: () => null,
});

function withUpdatedAt(activity: Activity): Activity {
  return { ...activity, updatedAt: new Date().toISOString() };
}

/** Set before the sign-out reload so the fresh page can confirm it. */
const SIGNED_OUT_FLAG = 'orbittask_signed_out';

/** Set before a sign-in started from a guest prompt, so the signed-in page can confirm the tasks moved. */
const GUEST_SIGN_IN_FLAG = 'orbittask_guest_sign_in';

/** The guest closed the sign-in card; it stays closed on this browser. */
const NUDGE_DISMISSED_KEY = 'orbittask_signin_nudge_dismissed';

/** Pause between the task window closing and the sign-in prompt appearing. */
const NUDGE_DELAY_MS = 700;

/** Drop a timer whose task no longer exists; it has nothing to log to. */
function timerFor(timer: FocusTimerSnapshot | null, activities: Activity[]): FocusTimerSnapshot | null {
  return timer && activities.some((a) => a.id === timer.activityId) ? timer : null;
}

export default function App({ initialUser, sessionError }: { initialUser: CloudUser | null; sessionError?: boolean }) {
  const [hydrated, setHydrated] = useState(false);
  const skipDirtyRef = useRef(true);

  const [activities, setActivities] = useState<Activity[]>([]);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(360);
  const [activeTab, setActiveTab] = useState<ActiveTab>('board');
  /** The board's date filter. Always opens on all dates. */
  const [selectedDate, setSelectedDate] = useState<string>('all');
  /** The calendar's own day. Not saved, so the calendar always opens on today. */
  const [calendarDate, setCalendarDate] = useState<string>(getTodayDateString());
  const [timer, setTimer] = useState<FocusTimerSnapshot | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [viewingActivityId, setViewingActivityId] = useState<string | null>(null);
  const [modalDefaultStatus, setModalDefaultStatus] = useState<ActivityStatus>('backlog');
  const [modalDefaultTime, setModalDefaultTime] = useState<string | undefined>(undefined);
  const [modalDefaultDate, setModalDefaultDate] = useState<string | undefined>(undefined);
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);
  const [isLimitModalOpen, setIsLimitModalOpen] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(true);
  const [nudgeShown, setNudgeShown] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistence = useSessionPersistence(
    (update) => {
      const upserts = update.upserts.map(normalizeActivity);
      setActivities((prev) => applyRemoteActivities(prev, { ...update, upserts }));

      if (update.deletes.length > 0) {
        setTimer((current) => (current && update.deletes.includes(current.activityId) ? null : current));
        setViewingActivityId((current) => (current && update.deletes.includes(current) ? null : current));
      }

      if (update.dailyGoalMinutes !== undefined) setDailyGoalMinutes(update.dailyGoalMinutes);
    },
    { initialUser, sessionError }
  );

  const { authReady, currentDocument, persistLocal } = persistence;
  const userId = persistence.user?.id;

  const tabPreferenceKey = `orbittask_last_tab_${userId ?? 'guest'}`;

  const activeTimerTask = timer ? activities.find((a) => a.id === timer.activityId) ?? null : null;
  const doingTasks = useMemo(() => activities.filter((a) => a.status === 'in_progress'), [activities]);

  // Latest committed state for handlers, so they stay stable across renders.
  const activitiesRef = useRef(activities);
  const timerRef = useRef(timer);
  useLayoutEffect(() => {
    activitiesRef.current = activities;
    timerRef.current = timer;
  });

  const showToast = useCallback((message: string, undo?: () => void) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, undo });
    toastTimerRef.current = setTimeout(() => setToast(null), undo ? 6000 : 3200);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  // Load the stored board once auth settles. localStorage is an external store that
  // the server render cannot read, so this is a one-time sync into React state.
  useEffect(() => {
    if (!authReady) return;
    const doc = currentDocument();
    skipDirtyRef.current = true;
    // Tasks saved before Build/Learn are converted as they load, on every device.
    // eslint-disable-next-line react/set-state-in-effect
    setActivities(doc.activities.map(normalizeActivity));
    setDailyGoalMinutes(doc.dailyGoalMinutes);
    setActiveTab(tabToOpen(localStorage.getItem(tabPreferenceKey) ?? doc.settings.lastTab));
    setTimer(timerFor(doc.timer, doc.activities));
    setHydrated(true);

    if (sessionStorage.getItem(SIGNED_OUT_FLAG)) {
      sessionStorage.removeItem(SIGNED_OUT_FLAG);
      showToast('Signed out');
    }

    if (userId && sessionStorage.getItem(GUEST_SIGN_IN_FLAG)) {
      sessionStorage.removeItem(GUEST_SIGN_IN_FLAG);
      showToast('Signed in · your tasks are saved to your account');
    }

    try {
      setNudgeDismissed(localStorage.getItem(NUDGE_DISMISSED_KEY) === '1');
    } catch {
      setNudgeDismissed(false);
    }

  }, [authReady, userId, currentDocument, showToast, tabPreferenceKey]);

  useEffect(() => {
    if (!hydrated) return;

    const doc: PersistedDocument = {
      schemaVersion: DOCUMENT_SCHEMA_VERSION,
      dailyGoalMinutes,
      settings: currentDocument().settings,
      activities,
      timer,
      updatedAt: new Date().toISOString(),
    };

    const markDirty = !skipDirtyRef.current;
    skipDirtyRef.current = false;
    persistLocal(doc, markDirty);
  }, [hydrated, activities, dailyGoalMinutes, currentDocument, timer, persistLocal]);

  const handleTabChange = useCallback((tab: ActiveTab) => {
    if (tab === 'calendar') setCalendarDate(getTodayDateString());
    setActiveTab(tab);

    try {
      localStorage.setItem(tabPreferenceKey, tab);
    } catch {
      // Navigation still works when this preference cannot be saved.
    }
  }, [tabPreferenceKey]);

  /** Add a work session ending now to an activity. */
  const logMinutes = useCallback((activityId: string, minutes: number) => {
    const now = new Date().toISOString();
    const session = createWorkSession(activityId, minutes);
    setActivities((prev) =>
      prev.map((a) => {
        if (a.id !== activityId) return a;

        return {
          ...a,
          actualMinutes: (a.actualMinutes || 0) + minutes,
          workSessions: [...(a.workSessions ?? []), session],
          updatedAt: now,
        };
      })
    );
  }, []);

  /** Save a timer's elapsed time (rounded to minutes) and return what was saved. */
  const saveTimer = useCallback(
    (current: FocusTimerSnapshot): number => {
      const minutes = Math.round(timerElapsedSeconds(current) / 60);

      if (minutes > 0) logMinutes(current.activityId, minutes);

      return minutes;
    },
    [logMinutes]
  );

  /** A task just finished, however it was done: end its focus timer and save the time. */
  const endTimerOnFinish = useCallback(
    (activityId: string) => {
      const timer = timerRef.current;

      if (timer?.activityId !== activityId) return;
      const saved = saveTimer(timer);
      setTimer(null);
      showToast(saved > 0 ? `Activity completed · saved ${formatMinutes(saved)}` : 'Activity completed');
    },
    [saveTimer, showToast]
  );

  const handleUpdateActivity = useCallback((updated: Activity) => {
    const previous = activitiesRef.current.find((a) => a.id === updated.id);
    const next = withUpdatedAt(updated);
    setActivities((prev) => {
      const exists = prev.some((a) => a.id === next.id);

      if (exists) return prev.map((a) => (a.id === next.id ? next : a));

      return [next, ...prev];
    });

    if (finishesTask(previous, next)) endTimerOnFinish(next.id);
  }, [endTimerOnFinish]);

  const handleDeleteActivity = useCallback((activityId: string) => {
    const removed = activitiesRef.current.find((a) => a.id === activityId);
    const removedTimer = timerRef.current?.activityId === activityId ? timerRef.current : null;
    setActivities((prev) => prev.filter((a) => a.id !== activityId));
    setTimer((current) => (current?.activityId === activityId ? null : current));
    showToast(
      'Activity deleted',
      removed
        ? () => {
            handleUpdateActivity(removed);

            // Unless another focus session started in the meantime, pick the timer back up.
            if (removedTimer) setTimer((current) => current ?? removedTimer);
            dismissToast();
          }
        : undefined
    );
  }, [showToast, dismissToast, handleUpdateActivity]);

  const handleMoveActivityStatus = useCallback((activityId: string, newStatus: ActivityStatus) => {
    const now = new Date().toISOString();
    const activity = activitiesRef.current.find((a) => a.id === activityId);
    setActivities((prev) => prev.map((a) => (a.id === activityId ? moveToStatus(a, newStatus, now) : a)));

    if (activity && finishesTask(activity, moveToStatus(activity, newStatus, now))) endTimerOnFinish(activityId);
  }, [endTimerOnFinish]);

  const handleOpenNewTaskModal = useCallback(
    (initialStatus: ActivityStatus = 'backlog', initialTime?: string, initialDate?: string) => {
      if (!userId && guestAtLimit(activitiesRef.current)) {
        setIsLimitModalOpen(true);

        return;
      }

      setEditingActivity(null);
      setModalDefaultStatus(initialStatus);
      setModalDefaultTime(initialTime);
      setModalDefaultDate(initialDate);
      setIsModalOpen(true);
    },
    [userId]
  );

  const { signIn } = persistence;

  const handleGuestSignIn = useCallback(async () => {
    sessionStorage.setItem(GUEST_SIGN_IN_FLAG, '1');

    try {
      await signIn();
    } catch (error) {
      sessionStorage.removeItem(GUEST_SIGN_IN_FLAG);
      showToast(error instanceof Error ? error.message : 'Google sign-in failed');
    }
  }, [signIn, showToast]);

  const dismissNudge = useCallback(() => {
    setNudgeDismissed(true);

    try {
      localStorage.setItem(NUDGE_DISMISSED_KEY, '1');
    } catch {
      // Storage blocked: the prompt stays closed for this visit only.
    }
  }, []);

  // Wait for a calm moment: no open window, no running focus timer. Then pop up after a short beat,
  // so the prompt lands once the new task is on the board rather than over the closing task window.
  const nudgeDue =
    hydrated &&
    !userId &&
    !isModalOpen &&
    !isLimitModalOpen &&
    !viewingActivityId &&
    !timer &&
    shouldNudgeGuest(activities, nudgeDismissed);

  useEffect(() => {
    if (!nudgeDue) return;
    const timeout = setTimeout(() => setNudgeShown(true), NUDGE_DELAY_MS);

    return () => {
      clearTimeout(timeout);
      setNudgeShown(false);
    };
  }, [nudgeDue]);

  const showNudge = nudgeDue && nudgeShown;

  const viewingActivity = viewingActivityId ? activities.find((a) => a.id === viewingActivityId) : undefined;

  // Ctrl+N opens a new task. On a Mac the browser keeps Cmd+N for a new window, but Ctrl+N is free.
  // Typing in a field keeps Ctrl+N's text meaning (next line), and an open task window keeps focus.
  const isViewingTask = viewingActivity !== undefined;
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.code !== 'KeyN' || e.repeat) return;

      if (isModalOpen || isViewingTask || isLimitModalOpen) return;
      const target = e.target instanceof HTMLElement ? e.target : null;

      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      handleOpenNewTaskModal('backlog');
    };

    window.addEventListener('keydown', onKeyDown);

    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, isViewingTask, isLimitModalOpen, handleOpenNewTaskModal]);

  const handleEditActivity = useCallback((act: Activity) => {
    setEditingActivity(act);
    setModalDefaultStatus(act.status);
    setModalDefaultTime(act.scheduledTime);
    setIsModalOpen(true);
  }, []);

  const handleViewActivity = useCallback((act: Activity) => setViewingActivityId(act.id), []);

  const handleCreateActivity = useCallback(
    (date: string, time?: string) =>
      handleOpenNewTaskModal(date === getTodayDateString() ? 'in_progress' : 'backlog', time, date),
    [handleOpenNewTaskModal]
  );

  const handleStartFocus = useCallback((act: Activity) => {
    const timer = timerRef.current;
    const activeTimerTask = timer ? activitiesRef.current.find((a) => a.id === timer.activityId) ?? null : null;

    if (timer?.activityId === act.id) {
      if (!timer.isRunning) setTimer({ ...timer, isRunning: true, startedAt: new Date().toISOString() });
      showToast(`Already focusing on ${act.title}`);

      return;
    }

    const saved = timer ? saveTimer(timer) : 0;
    setTimer({ activityId: act.id, secondsElapsed: 0, isRunning: true, startedAt: new Date().toISOString() });
    showToast(
      saved > 0 && activeTimerTask
        ? `Saved ${formatMinutes(saved)} to ${activeTimerTask.title} · Focus: ${act.title}`
        : `Focus session: ${act.title}`
    );
  }, [saveTimer, showToast]);

  const handleStopTimer = useCallback(() => {
    const timer = timerRef.current;

    if (!timer) return;
    const saved = saveTimer(timer);
    setTimer(null);
    showToast(saved > 0 ? `Focus stopped · saved ${formatMinutes(saved)}` : 'Focus stopped · under a minute, nothing logged');
  }, [saveTimer, showToast]);

  const handleCompleteActivity = useCallback(
    (activityId: string) => handleMoveActivityStatus(activityId, 'completed'),
    [handleMoveActivityStatus]
  );

  const handleExportData = () => {
    const dataStr =
      'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(activities, null, 2));

    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `orbittask_export_${getTodayDateString()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Activities exported to JSON');
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    if (!file) return;

    file
      .text()
      .then((text) => {
        const parsed = z.array(z.unknown()).safeParse(JSON.parse(text));

        if (!parsed.success) {
          showToast('Invalid JSON file format');

          return;
        }

        const now = new Date().toISOString();

        const imported: Activity[] = parsed.data.flatMap((item) => {
          const activity = storedActivitySchema.safeParse(item);

          return activity.success ? [{ ...activity.data, updatedAt: now }] : [];
        });

        if (!userId && countGuestTasks(imported) > GUEST_TASK_LIMIT) {
          setIsLimitModalOpen(true);

          return;
        }

        setActivities(imported);
        setTimer((current) => timerFor(current, imported));
        showToast(`Imported ${imported.length} activities`);
      })
      .catch(() => showToast('Failed to parse JSON file'));
  };

  const handleSignOut = async () => {
    try {
      await persistence.logout();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Sign out failed');

      return;
    }

    // A fresh page load resets every bit of the signed-in session's state.
    sessionStorage.setItem(SIGNED_OUT_FLAG, '1');
    window.location.reload();
  };

  return (
    <div className="min-h-screen bg-page text-slate-900 flex flex-col font-sans">
      <Navbar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenNewTaskModal={() => handleOpenNewTaskModal('backlog')}
        onExportData={handleExportData}
        onImportData={handleImportData}
        user={persistence.user}
        syncPhase={persistence.phase}
        lastError={persistence.lastError}
        onGoogleSignIn={persistence.signIn}
        onFlush={() => {
          void persistence.retrySync();
        }}
        onSignOut={() => {
          void handleSignOut();
        }}
      />

      <StatSummaryStrip
        activities={activities}
        dailyGoalMinutes={dailyGoalMinutes}
      />

      <main className="flex-1 pb-6 md:pb-8">
        <h1 className="sr-only">
          Tasky – Free Daily Planner, Kanban Board, Weekly Time-Blocking Calendar and Focus Timer
        </h1>
        {activeTab === 'board' && (
          <BoardView
            activities={activities}
            onDeleteActivity={handleDeleteActivity}
            onMoveActivityStatus={handleMoveActivityStatus}
            onStartFocus={handleStartFocus}
            onEditActivity={handleEditActivity}
            onViewActivity={handleViewActivity}
            activeTimerTaskId={activeTimerTask?.id}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />
        )}

        {activeTab === 'types' && (
          <ByTypeView
            activities={activities}
            signedIn={!!userId}
            onView={handleViewActivity}
            onDelete={handleDeleteActivity}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            activities={activities}
            selectedDate={calendarDate}
            onSelectDate={setCalendarDate}
            activeTimerTaskId={activeTimerTask?.id}
            onUpdateActivity={handleUpdateActivity}
            onDeleteActivity={handleDeleteActivity}
            onEditActivity={handleEditActivity}
            onViewActivity={handleViewActivity}
            onStartFocus={handleStartFocus}
            onCreateActivity={handleCreateActivity}
            onToast={showToast}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsView
            activities={activities}
            dailyGoalMinutes={dailyGoalMinutes}
            onUpdateDailyGoal={setDailyGoalMinutes}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 pb-24 md:pb-0">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-700">Tasky</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Free daily planner, personal kanban board, weekly time-blocking calendar, and focus timer. Works offline.
              </p>
            </div>
            <UsefulShelfBadge />
          </div>
          <nav
            aria-label="About Tasky"
            className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500"
          >
            {LANDING_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="hover:text-slate-900 transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </footer>

      {isModalOpen && (
        <TaskModal
          onClose={() => setIsModalOpen(false)}
          onSave={(edited) => {
            const latest = editingActivity && activitiesRef.current.find((a) => a.id === editingActivity.id);
            handleUpdateActivity(editingActivity && latest ? mergeTaskEdit(editingActivity, edited, latest) : edited);
          }}
          initialActivity={editingActivity}
          defaultStatus={modalDefaultStatus}
          defaultTime={modalDefaultTime}
          defaultDate={modalDefaultDate}
          doingTasks={doingTasks}
        />
      )}

      {viewingActivity && (
        <TaskDetailModal
          activity={viewingActivity}
          onClose={() => setViewingActivityId(null)}
          onSave={handleUpdateActivity}
          onEdit={(latest) => {
            setViewingActivityId(null);
            handleEditActivity(latest);
          }}
        />
      )}

      {activeTimerTask && timer && (
        <FocusTimerBar
          key={activeTimerTask.id}
          activity={activeTimerTask}
          timer={timer}
          onTimerChange={setTimer}
          onCompleteActivity={handleCompleteActivity}
          onStop={handleStopTimer}
        />
      )}

      <MobileBottomNav
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenNewTaskModal={() => handleOpenNewTaskModal('backlog')}
      />

      <OfflineIndicator signedIn={!!persistence.user} />

      {showNudge && (
        <GuestSignInNudge
          taskCount={countGuestTasks(activities)}
          onSignIn={() => void handleGuestSignIn()}
          onDismiss={dismissNudge}
        />
      )}

      {isLimitModalOpen && (
        <GuestTaskLimitModal
          taskCount={countGuestTasks(activities)}
          onSignIn={() => void handleGuestSignIn()}
          onClose={() => setIsLimitModalOpen(false)}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 sm:top-20 right-4 sm:right-6 z-50 bg-slate-900 text-white text-xs font-semibold pl-4 pr-2 py-2 min-h-10 rounded-xl shadow-xl border border-slate-800 animate-in flex items-center gap-3"
        >
          <span className="py-0.5">{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={toast.undo}
              className="px-2.5 py-1 rounded-lg text-indigo-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
