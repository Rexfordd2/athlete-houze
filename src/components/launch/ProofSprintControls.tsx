"use client";

import { useState, useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import {
  acceptCommercialProofSprintCaseAction,
  acceptComplimentaryProofSprintCaseAction,
  acknowledgeProofSprintDeliveryAction,
  approveProofSprintDeliverableAction,
  markProofSprintDeliveredAction,
  recordProofSprintReviewScheduledAction,
  requestProofSprintReviewAction,
  setProofSprintTaskCompletionAction,
} from "@/app/actions/proof-sprint-case-actions";
import {
  sourcesForDeliverable,
  type EvidenceSource,
} from "@/lib/launch-fulfillment/evidence";
import type { DeliverableKey } from "@/lib/launch-fulfillment/lifecycle";

export function OperatorAcceptButton({
  athleteId,
  commercial = false,
}: {
  athleteId: string;
  commercial?: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2" data-operator-action="accept">
      <GlowButton
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = commercial
              ? await acceptCommercialProofSprintCaseAction(athleteId)
              : await acceptComplimentaryProofSprintCaseAction(athleteId);
            setError(result.success ? null : result.error);
          })
        }
      >
        {commercial ? "Accept into capacity" : "Accept complimentary case"}
      </GlowButton>
      {error ? (
        <p role="alert" className="text-sm text-red-200">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function OperatorEvidenceApprovalForm({
  athleteId,
  options,
}: {
  athleteId: string;
  options: ReadonlyArray<{ key: DeliverableKey; label: string }>;
}) {
  const [deliverable, setDeliverable] = useState<DeliverableKey>(options[0]?.key ?? "athleteGraph");
  const sources = sourcesForDeliverable(deliverable);
  const [sourceLabel, setSourceLabel] = useState<EvidenceSource>(sources[0]);
  const [observedAt, setObservedAt] = useState("");
  const [statement, setStatement] = useState("");
  const [boundariesAcknowledged, setBoundariesAcknowledged] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const selectedSource = sources.includes(sourceLabel) ? sourceLabel : sources[0];

  if (options.length === 0) return null;

  return (
    <form
      className="grid gap-3 rounded-sm border border-white/10 p-4"
      data-operator-action="approve-with-evidence"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await approveProofSprintDeliverableAction({
            athleteId,
            deliverable,
            sourceLabel: selectedSource,
            observedAt,
            statement,
            boundariesAcknowledged,
          });
          setError(result.success ? null : result.error);
          if (result.success) {
            setStatement("");
            setBoundariesAcknowledged(false);
          }
        });
      }}
    >
      <p className="text-sm text-white/85">
        Approve one deliverable with the record you actually checked. A manual evidence note is
        the fallback when a partner feed is not connected. Card numbers are not accepted.
      </p>
      <label className="flex flex-col gap-2 text-xs text-muted">
        Deliverable
        <select
          className="min-h-11 rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white"
          value={deliverable}
          onChange={(event) => {
            const next = event.target.value as DeliverableKey;
            setDeliverable(next);
            setSourceLabel(sourcesForDeliverable(next)[0]);
          }}
        >
          {options.map((option) => (
            <option key={option.key} value={option.key}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-2 text-xs text-muted">
        Evidence source
        <select
          className="min-h-11 rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white"
          value={selectedSource}
          onChange={(event) => setSourceLabel(event.target.value as EvidenceSource)}
        >
          {sources.map((source) => (
            <option key={source} value={source}>
              {source}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-2 text-xs text-muted" htmlFor={`observed-${athleteId}`}>
        Date observed
        <input
          id={`observed-${athleteId}`}
          type="date"
          required
          value={observedAt}
          onChange={(event) => setObservedAt(event.target.value)}
          className="min-h-11 rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white"
        />
      </label>
      <label className="flex flex-col gap-2 text-xs text-muted" htmlFor={`evidence-${athleteId}`}>
        What was checked
        <textarea
          id={`evidence-${athleteId}`}
          required
          minLength={20}
          maxLength={600}
          value={statement}
          onChange={(event) => setStatement(event.target.value)}
          className="min-h-24 w-full rounded-sm border border-white/15 bg-black/30 p-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        />
      </label>
      <label className="flex items-start gap-2 text-xs text-white/85">
        <input
          type="checkbox"
          checked={boundariesAcknowledged}
          onChange={(event) => setBoundariesAcknowledged(event.target.checked)}
          className="mt-0.5 h-4 w-4"
          required
        />
        This note promises no scholarship, roster spot, NIL income, or coach contact, and it does
        not send outreach.
      </label>
      <GlowButton type="submit" disabled={pending || !boundariesAcknowledged}>
        Approve with evidence
      </GlowButton>
      {error ? (
        <p role="alert" className="text-sm text-red-200">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export function OperatorDeliverButton({ athleteId }: { athleteId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2" data-operator-action="deliver">
      <GlowButton
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await markProofSprintDeliveredAction(athleteId);
            setError(result.success ? null : result.error);
          })
        }
      >
        Mark delivered
      </GlowButton>
      {error ? (
        <p role="alert" className="text-sm text-red-200">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function OperatorScheduleForm({ athleteId }: { athleteId: string }) {
  const [notes, setNotes] = useState("");
  const [reviewAt, setReviewAt] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-2"
      data-operator-action="schedule"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await recordProofSprintReviewScheduledAction({
            athleteId,
            notes,
            reviewAt: reviewAt ? new Date(reviewAt).toISOString() : undefined,
          });
          setError(result.success ? null : result.error);
        });
      }}
    >
      <label className="flex flex-col gap-2 text-xs text-muted" htmlFor={`review-at-${athleteId}`}>
        Review date and time (optional)
        <input
          id={`review-at-${athleteId}`}
          type="datetime-local"
          value={reviewAt}
          onChange={(event) => setReviewAt(event.target.value)}
          className="min-h-11 rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white"
        />
      </label>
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

export function FamilyDeliveryAcknowledgement({ athleteId }: { athleteId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2" data-family-action="acknowledge-delivery">
      <GlowButton
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await acknowledgeProofSprintDeliveryAction(athleteId);
            setError(result.success ? null : result.error);
          })
        }
      >
        Acknowledge delivery
      </GlowButton>
      {error ? (
        <p role="alert" className="text-sm text-red-200">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function FamilyReviewRequestButton({ athleteId }: { athleteId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2" data-family-action="request-review">
      <GlowButton
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await requestProofSprintReviewAction(athleteId);
            setError(result.success ? null : result.error);
          })
        }
      >
        Request the 20-minute review
      </GlowButton>
      {error ? (
        <p role="alert" className="text-sm text-red-200">
          {error}
        </p>
      ) : null}
    </div>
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
