"use client";

import { useState, useTransition } from "react";
import {
  refreshSupportRequestsAction,
  submitAthleteCheckInAction,
  submitCoachVerificationAction,
  submitParentPulseAction,
  submitTrainerCheckInAction,
} from "@/app/actions/support-team-actions";
import { GlassPanel } from "@/components/ui/GlassPanel";

type CheckInKind =
  | "athlete_checkin"
  | "parent_pulse"
  | "coach_verification"
  | "trainer_checkin"
  | "operator_review";

type Field = { name: string; label: string; optional?: boolean };

const FORMS: Partial<
  Record<CheckInKind, { title: string; note: string; fields: Field[] }>
> = {
  athlete_checkin: {
    title: "Your weekly check-in",
    note: "This is your story of the week. Your team sees it at support-team visibility.",
    fields: [
      { name: "actionsCompleted", label: "Actions completed" },
      { name: "win", label: "Win" },
      { name: "challenge", label: "Challenge" },
      { name: "barrier", label: "Barrier" },
      { name: "lesson", label: "Lesson" },
      { name: "helpNeeded", label: "Help needed" },
      { name: "optionalEvidence", label: "Optional evidence", optional: true },
    ],
  },
  parent_pulse: {
    title: "Parent pulse",
    note: "Progress and logistics only. Parents cannot send athlete outreach from here.",
    fields: [
      { name: "observedChange", label: "Observed change" },
      { name: "logisticalBarrier", label: "Logistical barrier" },
      { name: "academicStability", label: "Academic stability" },
      { name: "supportNeeded", label: "Support needed" },
      { name: "progressNoticed", label: "Progress noticed" },
    ],
  },
  coach_verification: {
    title: "Coach verification",
    note: "Narrow athletic confirmation only — no family or private recovery fields.",
    fields: [
      { name: "attendanceOrIntent", label: "Attendance or intent" },
      { name: "currentStrength", label: "Current strength" },
      { name: "limitingFactor", label: "Limiting factor" },
      { name: "recommendation", label: "Recommendation" },
      { name: "optionalEvidence", label: "Optional evidence", optional: true },
    ],
  },
  trainer_checkin: {
    title: "Trainer check-in",
    note: "Readiness and load notes, kept non-clinical.",
    fields: [
      { name: "domainFocus", label: "Domain focus" },
      { name: "readinessNote", label: "Readiness note (non-clinical)" },
      { name: "limitingFactor", label: "Limiting factor" },
      { name: "nextFocus", label: "Next focus" },
      { name: "optionalEvidence", label: "Optional evidence", optional: true },
    ],
  },
};

const SUBMITTERS: Partial<
  Record<
    CheckInKind,
    (input: {
      requestId?: string;
      payload: Record<string, string>;
      expectedAthleteId?: string;
    }) => Promise<{ success: boolean; error?: string }>
  >
> = {
  athlete_checkin: submitAthleteCheckInAction,
  parent_pulse: submitParentPulseAction,
  coach_verification: submitCoachVerificationAction,
  trainer_checkin: submitTrainerCheckInAction,
};

export function SupportCheckInPanel({
  kind,
  viewerRoleLabel,
  openRequests,
  athleteId,
}: {
  kind: CheckInKind | null;
  viewerRoleLabel: string;
  openRequests: Array<{ id: string; kind: string }>;
  athleteId: string;
}) {
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = kind ? FORMS[kind] : undefined;
  const submit = kind ? SUBMITTERS[kind] : undefined;
  const matchingRequest = kind
    ? openRequests.find((request) => request.kind === kind)
    : undefined;

  function refresh() {
    setNotice(null);
    setError(null);
    startTransition(async () => {
      const result = await refreshSupportRequestsAction({
        expectedAthleteId: athleteId,
      });
      if (!result.success) {
        setError(result.error ?? "Could not refresh requests.");
        return;
      }
      setNotice(
        result.created > 0
          ? `Opened ${result.created} request${result.created === 1 ? "" : "s"} from current records.`
          : "No new requests — current records do not call for one.",
      );
    });
  }

  return (
    <div className="space-y-4">
      {notice ? (
        <p
          className="rounded-sm border border-gold/30 bg-gold/10 px-3 py-2 text-sm text-gold"
          role="status"
        >
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          className="rounded-sm border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-100"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {form && submit ? (
        <GlassPanel accentColor="#3d8bfd">
          <h2 className="font-hud text-xs uppercase tracking-[0.18em] text-electric">
            {form.title}
          </h2>
          <p className="mt-2 text-sm text-muted">{form.note}</p>
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              const formEl = event.currentTarget;
              const data = new FormData(formEl);
              const payload: Record<string, string> = {};
              for (const field of form.fields) {
                payload[field.name] = String(data.get(field.name) ?? "");
              }
              setNotice(null);
              setError(null);
              startTransition(async () => {
                const result = await submit({
                  requestId: matchingRequest?.id,
                  payload,
                  expectedAthleteId: athleteId,
                });
                if (!result.success) {
                  setError(result.error ?? "Nothing was saved. Try again.");
                  return;
                }
                formEl.reset();
                setNotice("Check-in submitted.");
              });
            }}
          >
            {form.fields.map((field) => (
              <label key={field.name} className="block text-sm text-muted">
                {field.label}
                <textarea
                  name={field.name}
                  className="mt-1 min-h-20 w-full rounded-sm border border-white/15 bg-black/40 px-3 py-2 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                  defaultValue=""
                  disabled={pending}
                  required={!field.optional}
                />
              </label>
            ))}
            <button
              type="submit"
              disabled={pending}
              className="min-h-11 rounded-sm bg-white/10 px-4 font-hud text-xs uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
            >
              Submit check-in
            </button>
          </form>
        </GlassPanel>
      ) : (
        <GlassPanel>
          <h2 className="font-hud text-xs uppercase tracking-[0.18em] text-gold">
            No check-in form for your role
          </h2>
          <p className="mt-2 text-sm text-muted">
            {viewerRoleLabel} accounts can read this board but do not file
            check-ins here.
          </p>
        </GlassPanel>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <button
          type="button"
          disabled={pending}
          className="min-h-11 rounded-sm border border-white/20 px-4 font-hud text-xs uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
          onClick={refresh}
        >
          Check for new requests
        </button>
        <p className="text-xs text-muted">
          Requests are recomputed only when you ask. Opening this page never
          creates one.
        </p>
      </div>
    </div>
  );
}
