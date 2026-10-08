"use client";

import { useState, useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import {
  acceptComplimentaryProofSprintCaseAction,
  createCommercialProofSprintCaseAction,
  recordCommercialProofSprintPaymentAction,
  acceptCommercialProofSprintCaseAction,
  approveProofSprintDeliverableAction,
  markProofSprintDeliveredAction,
  recordProofSprintReviewScheduledAction,
  requestProofSprintReviewAction,
  setProofSprintTaskCompletionAction,
} from "@/app/actions/proof-sprint-case-actions";
import type { DeliverableKey } from "@/lib/launch-fulfillment/lifecycle";


/** Separate paid enrollment path. Never grant a complimentary case on save. */
export function OperatorCreatePaidCaseForm() {
  const [athleteId, setAthleteId] = useState("");
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<string | null>(null);
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-sm border border-white/10 p-4"
      data-operator-action="create-paid"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await createCommercialProofSprintCaseAction(athleteId.trim());
          setStatus(result.success ? "Commercial case created. Refresh to review." : result.error);
        });
      }}
    >
      <label className="flex min-w-48 flex-1 flex-col gap-2 text-xs text-muted">
        Verified athlete ID (operator only)
        <input
          type="text"
          value={athleteId}
          onChange={(event) => setAthleteId(event.target.value)}
          autoComplete="off"
          className="min-h-11 rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white"
          placeholder="Athlete UUID"
          required
        />
      </label>
      <GlowButton type="submit" disabled={pending || !athleteId.trim()}>
        Create $150 paid case
      </GlowButton>
      {status ? <p role="status" className="w-full text-sm text-white/85">{status}</p> : null}
    </form>
  );
}

export function OperatorRecordOfflinePaymentForm({ athleteId }: { athleteId: string }) {
  const [method, setMethod] = useState<"cash" | "card_present" | "bank_transfer">("card_present");
  const [reference, setReference] = useState("");
  const [settled, setSettled] = useState(false);
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<string | null>(null);
  return (
    <form
      className="grid gap-3 rounded-sm border border-gold/20 bg-gold/5 p-4 sm:grid-cols-2"
      data-operator-action="record-in-person-payment"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await recordCommercialProofSprintPaymentAction({
            athleteId, method, reference: reference.trim(), confirmedSettled: settled,
          });
          setStatus(result.success ? "In-person receipt recorded. Refresh to accept intake." : result.error);
        });
      }}
    >
      <label className="flex flex-col gap-2 text-xs text-muted">
        In-person payment method
        <select
          className="min-h-11 rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white"
          value={method}
          onChange={(event) => setMethod(event.target.value as typeof method)}
        >
          <option value="card_present">Card present</option>
          <option value="cash">Cash</option>
          <option value="bank_transfer">Bank transfer (settled)</option>
        </select>
      </label>
      <label className="flex flex-col gap-2 text-xs text-muted">
        External receipt reference (no card data)
        <input
          type="text"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          pattern="[A-Za-z0-9][A-Za-z0-9_-]{5,63}"
          minLength={6}
          maxLength={64}
          autoComplete="off"
          className="min-h-11 rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white"
          required
        />
      </label>
      <label className="flex items-start gap-2 text-xs text-white/85 sm:col-span-2">
        <input
          type="checkbox"
          checked={settled}
          onChange={(event) => setSettled(event.target.checked)}
          className="mt-0.5 h-4 w-4"
          required
        />
        I independently verified the entire $150 was settled in person, issued a receipt,
        and retained the payment record for reconciliation.
      </label>
      <GlowButton type="submit" disabled={pending || !settled || reference.trim().length < 6}>
        Record verified in-person payment
      </GlowButton>
      {status ? <p role="status" className="text-sm text-white/85 sm:col-span-2">{status}</p> : null}
    </form>
  );
}

export function OperatorAcceptPaidCaseButton({ athleteId }: { athleteId: string }) {
  const [reviewed, setReviewed] = useState(false);
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<string | null>(null);
  return (
    <div className="space-y-3 rounded-sm border border-gold/20 p-3" data-operator-action="accept-paid">
      <label className="flex items-start gap-2 text-xs text-white/85">
        <input
          type="checkbox"
          checked={reviewed}
          onChange={(event) => setReviewed(event.target.checked)}
          className="mt-0.5 h-4 w-4"
        />
        I reviewed the complete athlete intake, current consent, family requirements,
        and delivery capacity. I accept the 72-hour fulfillment deadline.
      </label>
      <GlowButton
        type="button"
        disabled={pending || !reviewed}
        onClick={() => start(async () => {
          const result = await acceptCommercialProofSprintCaseAction({
            athleteId, intakeReviewed: reviewed,
          });
          setStatus(result.success ? \`Paid case accepted; due \${result.dueAt}\` : result.error);
        })}
      >
        Accept paid case
      </GlowButton>
      {status ? <p role="status" className="text-sm text-white/85">{status}</p> : null}
    </div>
  );
}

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
