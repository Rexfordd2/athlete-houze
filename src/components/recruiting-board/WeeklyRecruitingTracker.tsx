"use client";

import { useEffect, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  countCompletedTrackerDays,
  WEEKLY_TRACKER_INTRO,
  WEEKLY_TRACKER_STATUS_LABELS,
} from "@/lib/recruiting-board/weekly-tracker";
import type { WeeklyTrackerDisplayDay } from "@/lib/recruiting-board/weekly-tracker-display";
import type { WeeklyRecruitingTracker, WeeklyTrackerDayId } from "@/lib/recruiting-board/types";
import { updateWeeklyTrackerDay } from "@/components/recruiting-board/useRecruitingSession";
import { recruitingTrackerDayElementId } from "@/lib/recruiting-board/next-best-action";
import { cn } from "@/lib/cn";

interface WeeklyRecruitingTrackerProps {
  sessionId: string;
  tracker: WeeklyRecruitingTracker;
  /** Display-adapted day labels/tasks; day ids must match persisted tracker keys. */
  displayPlan: WeeklyTrackerDisplayDay[];
  onUpdated: () => void;
}

type DayDraft = {
  status: WeeklyRecruitingTracker["days"][WeeklyTrackerDayId]["status"];
  notes: string;
};

const STATUS_STYLES = {
  not_started: "border-white/15 bg-white/5 text-muted",
  in_progress: "border-sky-500/30 bg-sky-500/10 text-sky-100",
  done: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
} as const;

function TrackerDayCard({
  day,
  state,
  saving,
  error,
  onStatusChange,
  onNotesChange,
  onNotesSave,
}: {
  day: WeeklyTrackerDisplayDay;
  state: DayDraft;
  saving: boolean;
  error: string | null;
  onStatusChange: (status: DayDraft["status"]) => void;
  onNotesChange: (notes: string) => void;
  onNotesSave: () => void;
}) {
  return (
    <GlassPanel id={recruitingTrackerDayElementId(day.id)} className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">{day.label}</p>
          <h3 className="font-display text-lg text-white">What to do</h3>
        </div>
        <span
          className={cn(
            "rounded-sm border px-2 py-1 text-[10px] font-medium uppercase tracking-wider",
            STATUS_STYLES[state.status],
          )}
        >
          {WEEKLY_TRACKER_STATUS_LABELS[state.status]}
        </span>
      </div>

      <ul className="list-disc space-y-1.5 pl-5 text-sm text-white/90">
        {day.tasks.map((task) => (
          <li key={task}>{task}</li>
        ))}
      </ul>

      <div className="space-y-2">
        <label
          htmlFor={`tracker-status-${day.id}`}
          className="text-xs font-medium uppercase tracking-wider text-muted"
        >
          Status
        </label>
        <select
          id={`tracker-status-${day.id}`}
          value={state.status}
          disabled={saving}
          onChange={(event) =>
            onStatusChange(event.target.value as DayDraft["status"])
          }
          className="min-h-11 w-full rounded-sm border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-gold/40"
        >
          {Object.entries(WEEKLY_TRACKER_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value} className="bg-black text-white">
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <label
          htmlFor={`tracker-notes-${day.id}`}
          className="text-xs font-medium uppercase tracking-wider text-muted"
        >
          Notes
        </label>
        <textarea
          id={`tracker-notes-${day.id}`}
          value={state.notes}
          disabled={saving}
          onChange={(event) => onNotesChange(event.target.value)}
          onBlur={() => onNotesSave()}
          rows={3}
          placeholder="Write who you contacted, what you checked, or what is next."
          className="w-full rounded-sm border border-white/15 bg-black/30 p-3 text-sm leading-relaxed text-white/90 outline-none focus:border-gold/40"
        />
        <p className="text-xs text-muted">
          Notes stay in your session only. Do not add private contact info.
        </p>
      </div>

      {error && <p className="text-xs text-red-300">{error}</p>}
      {saving && <p className="text-xs text-muted">Saving...</p>}
    </GlassPanel>
  );
}

export function WeeklyRecruitingTracker({
  sessionId,
  tracker,
  displayPlan,
  onUpdated,
}: WeeklyRecruitingTrackerProps) {
  const [drafts, setDrafts] = useState<Record<WeeklyTrackerDayId, DayDraft>>(() => tracker.days);
  const [savingDay, setSavingDay] = useState<WeeklyTrackerDayId | null>(null);
  const [errors, setErrors] = useState<Partial<Record<WeeklyTrackerDayId, string>>>({});

  useEffect(() => {
    setDrafts(tracker.days);
  }, [tracker]);

  const completedDays = countCompletedTrackerDays(tracker);

  async function persistDay(dayId: WeeklyTrackerDayId, patch: Partial<DayDraft>) {
    setSavingDay(dayId);
    setErrors((prev) => ({ ...prev, [dayId]: undefined }));

    try {
      await updateWeeklyTrackerDay(sessionId, dayId, patch);
      onUpdated();
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        [dayId]: err instanceof Error ? err.message : "Could not save tracker.",
      }));
    } finally {
      setSavingDay(null);
    }
  }

  function handleStatusChange(dayId: WeeklyTrackerDayId, status: DayDraft["status"]) {
    setDrafts((prev) => ({
      ...prev,
      [dayId]: { ...prev[dayId], status },
    }));
    void persistDay(dayId, { status });
  }

  function handleNotesChange(dayId: WeeklyTrackerDayId, notes: string) {
    setDrafts((prev) => ({
      ...prev,
      [dayId]: { ...prev[dayId], notes },
    }));
  }

  function handleNotesSave(dayId: WeeklyTrackerDayId) {
    const notes = drafts[dayId]?.notes ?? "";
    const savedNotes = tracker.days[dayId]?.notes ?? "";
    if (notes === savedNotes) return;
    void persistDay(dayId, { notes });
  }

  return (
    <section className="space-y-4">
      <GlassPanel className="space-y-2">
        <h2 className="font-display text-xl text-white">Your week checklist</h2>
        <p className="text-sm text-muted">{WEEKLY_TRACKER_INTRO}</p>
        <p className="text-sm text-white/90">
          Progress: {completedDays} of {displayPlan.length} steps marked done
        </p>
      </GlassPanel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {displayPlan.map((day) => (
          <TrackerDayCard
            key={day.id}
            day={day}
            state={drafts[day.id]}
            saving={savingDay === day.id}
            error={errors[day.id] ?? null}
            onStatusChange={(status) => handleStatusChange(day.id, status)}
            onNotesChange={(notes) => handleNotesChange(day.id, notes)}
            onNotesSave={() => handleNotesSave(day.id)}
          />
        ))}
      </div>
    </section>
  );
}
