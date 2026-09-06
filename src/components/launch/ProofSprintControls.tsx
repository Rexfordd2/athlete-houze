"use client";

import { useState, useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import {
  acceptComplimentaryProofSprintCaseAction,
  approveProofSprintDeliverableAction,
  markProofSprintDeliveredAction,
  recordProofSprintReviewScheduledAction,
  requestProofSprintReviewAction,
  setProofSprintTaskCompletionAction,
} from "@/app/actions/proof-sprint-case-actions";
import type { DeliverableKey } from "@/lib/launch-fulfillment/lifecycle";

export function OperatorAcceptButton({ athleteId }: { athleteId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2" data-operator-action="accept">
      <GlowButton
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await acceptComplimentaryProofSprintCaseAction(athleteId);
            setError(result.success ? null : result.error);
          })
        }
      >
        Accept complimentary case
      </GlowButton>
      {error ? <p className="text-sm text-red-200">{error}</p> : null}
    </div>
  );
}

export function OperatorApproveButton({
  athleteId,
  deliverable,
  label,
}: {
  athleteId: string;
  deliverable: DeliverableKey;
  label: string;
}) {
  const [pending, start] = useTransition();
  return (
    <span data-operator-action={`approve-${deliverable}`}>
    <GlowButton
      type="button"
      variant="ghost"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await approveProofSprintDeliverableAction({ athleteId, deliverable });
        })
      }
    >
      Approve {label}
    </GlowButton>
    </span>
  );
}

export function OperatorDeliverButton({ athleteId }: { athleteId: string }) {
  const [pending, start] = useTransition();
  return (
    <div data-operator-action="deliver">
    <GlowButton
      type="button"
      disabled={pending}
      onClick={() => start(async () => { await markProofSprintDeliveredAction(athleteId); })}
    >
      Mark delivered
    </GlowButton>
    </div>
  );
}

export function OperatorScheduleForm({ athleteId }: { athleteId: string }) {
  const [notes, setNotes] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-2"
      data-operator-action="schedule"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await recordProofSprintReviewScheduledAction({ athleteId, notes });
          setError(result.success ? null : result.error);
        });
      }}
    >
      <label className="block text-xs text-muted" htmlFor={`schedule-${athleteId}`}>
        Review scheduling note (not an automated booking confirmation)
      </label>
      <textarea
        id={`schedule-${athleteId}`}
        className="min-h-20 w-full rounded-sm border border-white/15 bg-black/30 p-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        required
      />
      <GlowButton type="submit" disabled={pending}>
        Record scheduled status
      </GlowButton>
      {error ? <p className="text-sm text-red-200">{error}</p> : null}
    </form>
  );
}

export function FamilyReviewRequestButton({ athleteId }: { athleteId: string }) {
  const [pending, start] = useTransition();
  return (
    <GlowButton
      type="button"
      disabled={pending}
      onClick={() => start(async () => { await requestProofSprintReviewAction(athleteId); })}
    >
      Request the 20-minute review
    </GlowButton>
  );
}

export function FamilyTaskToggle({
  athleteId,
  taskId,
  completed,
  label,
}: {
  athleteId: string;
  taskId: string;
  completed: boolean;
  label: string;
}) {
  const [pending, start] = useTransition();
  return (
    <label className="flex min-h-11 items-start gap-3 text-sm text-white/90">
      <input
        type="checkbox"
        className="mt-1 h-4 w-4 accent-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        checked={completed}
        disabled={pending}
        onChange={(event) =>
          start(async () => {
            await setProofSprintTaskCompletionAction({
              athleteId,
              taskId,
              completed: event.target.checked,
            });
          })
        }
      />
      <span>{label}</span>
    </label>
  );
}
