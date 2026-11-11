"use client";

import { useState, useTransition, type ReactNode } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import {
  confirmProofSprintEligibilityAction,
  openProofSprintCaseAction,
  recordProofSprintOfflinePaymentAction,
  recordProofSprintRefundAction,
  recordProofSprintReviewCompletedAction,
  reserveProofSprintAppointmentAction,
  searchProofSprintAthletesAction,
  voidProofSprintLedgerEntryAction,
} from "@/app/actions/proof-sprint-case-actions";
import {
  OFFLINE_PAYMENT_METHODS,
  OFFLINE_PAYMENT_METHOD_LABEL,
} from "@/lib/launch-fulfillment/payments";
import { PILOT_AGE_BAND_OPTIONS, type PilotAgeBand } from "@/lib/founding-athlete/age-band";

const INPUT =
  "min-h-11 rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60";

type Result = { success: true } | { success: false; error: string };

function useFormAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  function run(action: () => Promise<Result>, doneMessage: string, onSuccess?: () => void) {
    start(async () => {
      const result = await action();
      if (result.success) {
        setError(null);
        setDone(doneMessage);
        onSuccess?.();
      } else {
        setDone(null);
        setError(result.error);
      }
    });
  }
  return { pending, error, done, run };
}

function Feedback({ error, done }: { error: string | null; done: string | null }) {
  if (error) {
    return (
      <p role="alert" className="text-sm text-red-200">
        {error}
      </p>
    );
  }
  if (done) {
    return (
      <p role="status" className="text-sm text-emerald-200">
        {done}
      </p>
    );
  }
  return null;
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-2 text-xs text-muted" htmlFor={htmlFor}>
      {label}
      {children}
    </label>
  );
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function OperatorOpenCaseForm() {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<
    Array<{ athleteId: string; displayName: string; gradYear: number; positionCode: string | null; hasCase: boolean }>
  >([]);
  const [athleteId, setAthleteId] = useState("");
  const [accessPath, setAccessPath] = useState<"commercial_reservation" | "complimentary_team">(
    "commercial_reservation",
  );
  const [note, setNote] = useState("");
  const [searching, startSearch] = useTransition();
  const [searchError, setSearchError] = useState<string | null>(null);
  const { pending, error, done, run } = useFormAction();
  const selected = matches.find((m) => m.athleteId === athleteId);

  return (
    <div className="grid gap-4" data-operator-action="open-case">
      <form
        className="flex flex-wrap items-end gap-3"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          startSearch(async () => {
            const result = await searchProofSprintAthletesAction(query);
            if (result.success) {
              setMatches(result.athletes);
              setSearchError(result.athletes.length ? null : "No saved athlete matches that name.");
              setAthleteId("");
            } else {
              setMatches([]);
              setSearchError(result.error);
            }
          });
        }}
      >
        <Field label="Find athlete by name" htmlFor="ps-athlete-search">
          <input
            id="ps-athlete-search"
            className={INPUT}
            value={query}
            minLength={2}
            maxLength={60}
            required
            onChange={(event) => setQuery(event.target.value)}
          />
        </Field>
        <GlowButton type="submit" variant="ghost" disabled={searching}>
          Search
        </GlowButton>
      </form>
      {searchError ? <p role="alert" className="text-sm text-red-200">{searchError}</p> : null}
      {matches.length ? (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(
              () => openProofSprintCaseAction({ athleteId, accessPath, accessNote: note }),
              "Case opened. It appears in the queue below.",
              () => setNote(""),
            );
          }}
        >
          <fieldset className="grid gap-2">
            <legend className="text-xs text-muted">Athlete</legend>
            {matches.map((match) => (
              <label key={match.athleteId} className="flex min-h-11 items-center gap-3 text-sm text-white/90">
                <input
                  type="radio"
                  name="ps-athlete"
                  value={match.athleteId}
                  checked={athleteId === match.athleteId}
                  disabled={match.hasCase}
                  onChange={() => setAthleteId(match.athleteId)}
                  className="h-4 w-4"
                />
                <span>
                  {match.displayName} · {match.positionCode ?? "position not set"} · class of {match.gradYear}
                  {match.hasCase ? " · already has a case" : ""}
                </span>
              </label>
            ))}
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="text-xs text-muted">Access path</legend>
            <label className="flex min-h-11 items-center gap-3 text-sm text-white/90">
              <input
                type="radio"
                name="ps-access"
                checked={accessPath === "commercial_reservation"}
                onChange={() => setAccessPath("commercial_reservation")}
                className="h-4 w-4"
              />
              Reserved service, paid in person
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm text-white/90">
              <input
                type="radio"
                name="ps-access"
                checked={accessPath === "complimentary_team"}
                onChange={() => setAccessPath("complimentary_team")}
                className="h-4 w-4"
              />
              Complimentary team case (approved cohort, no payment)
            </label>
          </fieldset>
          <Field
            label={accessPath === "complimentary_team" ? "Approved cohort" : "How the reservation was requested"}
            htmlFor="ps-access-note"
          >
            <input
              id="ps-access-note"
              className={INPUT}
              value={note}
              minLength={5}
              maxLength={200}
              required
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          <p className="text-xs text-muted">
            The access path is fixed once the case is open. A complimentary case is never converted to a paid one.
          </p>
          <GlowButton type="submit" disabled={pending || !selected || selected.hasCase}>
            Open case
          </GlowButton>
          <Feedback error={error} done={done} />
        </form>
      ) : null}
    </div>
  );
}

export function OperatorEligibilityForm({
  athleteId,
  youthHint,
  ageCheckOnly = false,
}: {
  athleteId: string;
  youthHint: boolean;
  ageCheckOnly?: boolean;
}) {
  const [checked, setChecked] = useState(false);
  const [ageBand, setAgeBand] = useState<PilotAgeBand | null>(null);
  const { pending, error, done, run } = useFormAction();
  return (
    <form
      className="grid gap-3"
      data-operator-action="confirm-eligibility"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () => confirmProofSprintEligibilityAction({ athleteId, inPersonCheck: checked, ageBand }),
          ageCheckOnly ? "In-person age check recorded." : "Eligibility confirmed from saved records.",
        );
      }}
    >
      <p className="text-sm text-white/85">
        {ageCheckOnly
          ? "This case was confirmed before the age check was recorded. Record it before acceptance or delivery. "
          : null}
        The server checks the saved football profile, the first saved board, and current{" "}
        {youthHint ? "parent or guardian" : "athlete or guardian"} acknowledgements. Intake and consent
        times come from those records, not from today.
      </p>
      <fieldset className="grid gap-1" data-age-band>
        <legend className="text-xs text-muted">
          Age checked in person. A class year cannot prove age, so check ID or the parent&apos;s statement.
        </legend>
        {PILOT_AGE_BAND_OPTIONS.map((option) => (
          <label key={option.value} className="flex min-h-11 items-center gap-3 text-sm text-white/90">
            <input
              type="radio"
              name={`ps-age-band-${athleteId}`}
              value={option.value}
              checked={ageBand === option.value}
              onChange={() => setAgeBand(option.value)}
              className="h-4 w-4"
            />
            {option.value === "under_13"
              ? "Under 13 (not eligible, nothing is saved)"
              : option.value === "ages_13_17"
                ? "13 to 17 (parent or guardian must take part)"
                : "18 or older"}
          </label>
        ))}
      </fieldset>
      <label className="flex items-start gap-2 text-xs text-white/85">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => setChecked(event.target.checked)}
          className="mt-0.5 h-4 w-4"
          required
        />
        I checked the athlete&apos;s age and, for a minor, spoke with the parent or guardian in person.
      </label>
      <GlowButton type="submit" disabled={pending || !checked || !ageBand}>
        {ageCheckOnly ? "Record age check" : "Confirm eligibility"}
      </GlowButton>
      <Feedback error={error} done={done} />
    </form>
  );
}

export function OperatorAppointmentForm({ athleteId, hasAppointment }: { athleteId: string; hasAppointment: boolean }) {
  const [when, setWhen] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const { pending, error, done, run } = useFormAction();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      data-operator-action="reserve-appointment"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () =>
            reserveProofSprintAppointmentAction({
              athleteId,
              scheduledFor: new Date(when).toISOString(),
              locationLabel: location,
              notes,
            }),
          hasAppointment ? "Appointment moved. The earlier time stays in history." : "Appointment reserved.",
        );
      }}
    >
      <Field label="Date and time" htmlFor={`appt-when-${athleteId}`}>
        <input
          id={`appt-when-${athleteId}`}
          type="datetime-local"
          className={INPUT}
          value={when}
          required
          onChange={(event) => setWhen(event.target.value)}
        />
      </Field>
      <Field label="Where (general place, no address needed)" htmlFor={`appt-where-${athleteId}`}>
        <input
          id={`appt-where-${athleteId}`}
          className={INPUT}
          value={location}
          minLength={2}
          maxLength={80}
          required
          onChange={(event) => setLocation(event.target.value)}
        />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Note (optional)" htmlFor={`appt-notes-${athleteId}`}>
          <input
            id={`appt-notes-${athleteId}`}
            className={INPUT}
            value={notes}
            maxLength={280}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
      </div>
      <div className="sm:col-span-2 grid gap-2">
        <GlowButton type="submit" variant="ghost" disabled={pending}>
          {hasAppointment ? "Move appointment" : "Reserve appointment"}
        </GlowButton>
        <Feedback error={error} done={done} />
      </div>
    </form>
  );
}

function MethodSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <select id={id} className={INPUT} value={value} onChange={(event) => onChange(event.target.value)}>
      {OFFLINE_PAYMENT_METHODS.map((method) => (
        <option key={method} value={method}>
          {OFFLINE_PAYMENT_METHOD_LABEL[method]}
        </option>
      ))}
    </select>
  );
}

export function OperatorOfflinePaymentForm({
  athleteId,
  expectedUpdatedAt,
  balanceDueLabel,
}: {
  athleteId: string;
  expectedUpdatedAt: string;
  balanceDueLabel: string;
}) {
  const [amount, setAmount] = useState("");
  const [collectedOn, setCollectedOn] = useState(today());
  const [method, setMethod] = useState<string>(OFFLINE_PAYMENT_METHODS[0]);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [verified, setVerified] = useState(false);
  const { pending, error, done, run } = useFormAction();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      data-operator-action="record-offline-payment"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () =>
            recordProofSprintOfflinePaymentAction({
              athleteId,
              amount,
              collectedOn,
              method,
              reference,
              note,
              expectedUpdatedAt,
            }),
          "Payment recorded.",
          () => {
            setAmount("");
            setReference("");
            setNote("");
            setVerified(false);
          },
        );
      }}
    >
      <p className="sm:col-span-2 text-sm text-white/85">
        Record money you already collected in person. Balance due: {balanceDueLabel}. Never enter a card
        number, bank details, or a full account number — only your own receipt number.
      </p>
      <Field label="Amount collected (USD)" htmlFor={`pay-amount-${athleteId}`}>
        <input
          id={`pay-amount-${athleteId}`}
          inputMode="decimal"
          className={INPUT}
          value={amount}
          required
          onChange={(event) => setAmount(event.target.value)}
        />
      </Field>
      <Field label="Date collected" htmlFor={`pay-date-${athleteId}`}>
        <input
          id={`pay-date-${athleteId}`}
          type="date"
          className={INPUT}
          value={collectedOn}
          max={today()}
          required
          onChange={(event) => setCollectedOn(event.target.value)}
        />
      </Field>
      <Field label="How it was collected" htmlFor={`pay-method-${athleteId}`}>
        <MethodSelect id={`pay-method-${athleteId}`} value={method} onChange={setMethod} />
      </Field>
      <Field label="Your receipt or reference number" htmlFor={`pay-ref-${athleteId}`}>
        <input
          id={`pay-ref-${athleteId}`}
          className={INPUT}
          value={reference}
          minLength={3}
          maxLength={40}
          required
          autoComplete="off"
          onChange={(event) => setReference(event.target.value)}
        />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Note (optional)" htmlFor={`pay-note-${athleteId}`}>
          <input
            id={`pay-note-${athleteId}`}
            className={INPUT}
            value={note}
            maxLength={200}
            autoComplete="off"
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      </div>
      <label className="sm:col-span-2 flex items-start gap-2 text-xs text-white/85">
        <input
          type="checkbox"
          checked={verified}
          onChange={(event) => setVerified(event.target.checked)}
          className="mt-0.5 h-4 w-4"
          required
        />
        I personally confirmed this money was collected.
      </label>
      <div className="sm:col-span-2 grid gap-2">
        <GlowButton type="submit" disabled={pending || !verified}>
          Record in-person payment
        </GlowButton>
        <Feedback error={error} done={done} />
      </div>
    </form>
  );
}

export function OperatorRefundForm({
  athleteId,
  expectedUpdatedAt,
}: {
  athleteId: string;
  expectedUpdatedAt: string;
}) {
  const [amount, setAmount] = useState("");
  const [refundedOn, setRefundedOn] = useState(today());
  const [method, setMethod] = useState<string>(OFFLINE_PAYMENT_METHODS[0]);
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const { pending, error, done, run } = useFormAction();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      data-operator-action="record-refund"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () =>
            recordProofSprintRefundAction({
              athleteId,
              amount,
              refundedOn,
              method,
              reference,
              reason,
              expectedUpdatedAt,
            }),
          "Refund recorded. The original payment stays in the ledger.",
        );
      }}
    >
      <Field label="Amount refunded (USD)" htmlFor={`refund-amount-${athleteId}`}>
        <input
          id={`refund-amount-${athleteId}`}
          inputMode="decimal"
          className={INPUT}
          value={amount}
          required
          onChange={(event) => setAmount(event.target.value)}
        />
      </Field>
      <Field label="Date refunded" htmlFor={`refund-date-${athleteId}`}>
        <input
          id={`refund-date-${athleteId}`}
          type="date"
          className={INPUT}
          value={refundedOn}
          max={today()}
          required
          onChange={(event) => setRefundedOn(event.target.value)}
        />
      </Field>
      <Field label="How it was returned" htmlFor={`refund-method-${athleteId}`}>
        <MethodSelect id={`refund-method-${athleteId}`} value={method} onChange={setMethod} />
      </Field>
      <Field label="Refund receipt or reference" htmlFor={`refund-ref-${athleteId}`}>
        <input
          id={`refund-ref-${athleteId}`}
          className={INPUT}
          value={reference}
          minLength={3}
          maxLength={40}
          required
          autoComplete="off"
          onChange={(event) => setReference(event.target.value)}
        />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Reason" htmlFor={`refund-reason-${athleteId}`}>
          <input
            id={`refund-reason-${athleteId}`}
            className={INPUT}
            value={reason}
            minLength={10}
            maxLength={200}
            required
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
      </div>
      <div className="sm:col-span-2 grid gap-2">
        <GlowButton type="submit" variant="ghost" disabled={pending}>
          Record refund
        </GlowButton>
        <Feedback error={error} done={done} />
      </div>
    </form>
  );
}

export function OperatorVoidEntryForm({
  athleteId,
  entryId,
  expectedUpdatedAt,
}: {
  athleteId: string;
  entryId: string;
  expectedUpdatedAt: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, error, done, run } = useFormAction();
  if (!open) {
    return (
      <button
        type="button"
        className="min-h-11 text-xs text-gold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        onClick={() => setOpen(true)}
      >
        Correct this entry
      </button>
    );
  }
  return (
    <form
      className="grid gap-2"
      data-operator-action="void-entry"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () => voidProofSprintLedgerEntryAction({ athleteId, entryId, reason, expectedUpdatedAt }),
          "Entry voided. Both entries stay in the ledger. Record the correct amount as a new entry.",
        );
      }}
    >
      <Field label="Why this entry is wrong" htmlFor={`void-${entryId}`}>
        <input
          id={`void-${entryId}`}
          className={INPUT}
          value={reason}
          minLength={10}
          maxLength={200}
          required
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      <GlowButton type="submit" variant="ghost" disabled={pending}>
        Void entry
      </GlowButton>
      <Feedback error={error} done={done} />
    </form>
  );
}

export function OperatorReviewCompletedForm({ athleteId }: { athleteId: string }) {
  const [notes, setNotes] = useState("");
  const { pending, error, done, run } = useFormAction();
  return (
    <form
      className="grid gap-2"
      data-operator-action="review-completed"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () => recordProofSprintReviewCompletedAction({ athleteId, notes }),
          "Review recorded as held.",
        );
      }}
    >
      <Field label="What the 20-minute review covered" htmlFor={`review-held-${athleteId}`}>
        <textarea
          id={`review-held-${athleteId}`}
          className="min-h-20 w-full rounded-sm border border-white/15 bg-black/30 p-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          value={notes}
          minLength={10}
          maxLength={600}
          required
          onChange={(event) => setNotes(event.target.value)}
        />
      </Field>
      <GlowButton type="submit" disabled={pending}>
        Record review held
      </GlowButton>
      <Feedback error={error} done={done} />
    </form>
  );
}
