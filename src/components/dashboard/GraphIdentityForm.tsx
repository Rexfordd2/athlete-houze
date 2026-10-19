"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateCanonicalIdentityAction } from "@/app/actions/update-canonical-identity";
import { requestGraphSave } from "@/lib/athlete-graph/save-request";
import { isCustomerSportCode, sportRoleLabel } from "@/lib/athlete-houze/customer-sports";
import {
  CLASSIFICATION_OPTIONS,
  PRIMARY_SPORT_OPTIONS,
  US_STATE_OPTIONS,
  positionsForSport,
  setupValidationMessage,
  validateCanonicalIdentityUpdate,
  type PrimarySport,
  type SetupClassification,
} from "@/lib/auth/canonical-setup-schema";

export interface GraphIdentityDraft {
  athleteId: string;
  displayName: string;
  gradYear: number | null;
  positionCode: string | null;
  homeState: string | null;
  classification: string | null;
  primarySport: string | null;
}

function graduationYearOptions(current: number | null): number[] {
  const thisYear = new Date().getUTCFullYear();
  const years: number[] = [];
  for (let year = thisYear - 1; year <= thisYear + 10; year += 1) {
    years.push(year);
  }
  // A saved year outside the window stays selectable, so opening the form
  // cannot silently reassign a class year the athlete never changed.
  if (current && !years.includes(current)) years.unshift(current);
  return years;
}

function asClassification(value: string | null): SetupClassification {
  return value === "high_school" ? "high_school" : "adult";
}

function asSport(value: string | null): PrimarySport | "" {
  if (value === "other" || isCustomerSportCode(value)) return value;
  return "";
}

function positionForSport(sport: PrimarySport, position: string): string | null {
  const trimmed = position.trim();
  if (!trimmed) return null;
  const match = positionsForSport(sport).find(
    (row) => row.value.toUpperCase() === trimmed.toUpperCase(),
  );
  return match ? match.value : null;
}

const inputClass =
  "min-h-11 w-full rounded-sm border border-white/15 bg-black/40 px-3 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60";

/**
 * Edit the saved canonical identity in place, beside the facts it changes.
 *
 * These are the Setup fields — name, class year, position, state, level, sport
 * — validated by the canonical Setup schema and written through the canonical
 * update path. They are not Clerk account settings, and this form does not
 * gate access: the athlete record already exists.
 */
export function GraphIdentityForm({ identity }: { identity: GraphIdentityDraft }) {
  const router = useRouter();
  const headingId = useId();
  const [displayName, setDisplayName] = useState(identity.displayName);
  const [gradYear, setGradYear] = useState(
    identity.gradYear ? String(identity.gradYear) : "",
  );
  const [position, setPosition] = useState(identity.positionCode ?? "");
  const [homeState, setHomeState] = useState(identity.homeState ?? "");
  const [classification, setClassification] = useState<SetupClassification>(
    asClassification(identity.classification),
  );
  const [primarySport, setPrimarySport] = useState<PrimarySport | "">(
    asSport(identity.primarySport),
  );
  const [guardianAcknowledged, setGuardianAcknowledged] = useState(false);
  const [message, setMessage] = useState<
    { kind: "ok" | "error"; text: string } | null
  >(null);
  const [pending, startTransition] = useTransition();

  const positionChoices = useMemo(
    () => positionsForSport(primarySport),
    [primarySport],
  );
  const yearChoices = useMemo(
    () => graduationYearOptions(identity.gradYear),
    [identity.gradYear],
  );

  /*
   * A minor editing their own profile confirms guardian supervision, matching
   * the safeguard Setup applies. The server re-checks it against the stored
   * relationship, so this control is a prompt, not the enforcement.
   */
  const needsGuardianAck =
    classification === "high_school" &&
    asClassification(identity.classification) !== "high_school";

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    if (!primarySport) {
      setMessage({ kind: "error", text: "Choose your sport." });
      return;
    }

    const payload = {
      athleteId: identity.athleteId,
      displayName,
      classification,
      primarySport,
      position: positionForSport(primarySport, position),
      gradYear: Number(gradYear),
      state: homeState || null,
      guardianAcknowledged,
    };

    const parsed = validateCanonicalIdentityUpdate(payload);
    if (!parsed.success) {
      setMessage({ kind: "error", text: setupValidationMessage(parsed.error) });
      return;
    }

    startTransition(async () => {
      const result = await requestGraphSave(() =>
        updateCanonicalIdentityAction(parsed.data),
      );
      if (!result.success) {
        // Values stay on screen so a failed save is retryable, not retyped.
        setMessage({ kind: "error", text: result.error });
        return;
      }
      setMessage({ kind: "ok", text: "Saved. Your athlete record is updated." });
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={submit}
      aria-labelledby={headingId}
      className="space-y-4 rounded-sm border border-white/10 p-4"
    >
      <p
        id={headingId}
        className="font-hud text-[10px] uppercase tracking-[0.2em] text-muted"
      >
        Edit saved identity
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-xs uppercase tracking-wider text-muted">
          Name
          <input
            type="text"
            value={displayName}
            maxLength={120}
            required
            onChange={(event) => setDisplayName(event.target.value)}
            className={`${inputClass} normal-case tracking-normal`}
          />
        </label>

        <label className="space-y-1 text-xs uppercase tracking-wider text-muted">
          Class year
          <select
            value={gradYear}
            required
            onChange={(event) => setGradYear(event.target.value)}
            className={`${inputClass} normal-case tracking-normal`}
          >
            <option value="">Select…</option>
            {yearChoices.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs uppercase tracking-wider text-muted">
          Sport
          <select
            value={primarySport}
            onChange={(event) => {
              const next = event.target.value as PrimarySport | "";
              setPrimarySport(next);
              setPosition((current) => (next ? positionForSport(next, current) ?? "" : ""));
            }}
            className={`${inputClass} normal-case tracking-normal`}
          >
            <option value="">Choose your sport</option>
            {PRIMARY_SPORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        {positionChoices.length > 0 ? (
          <label className="space-y-1 text-xs uppercase tracking-wider text-muted">
            {primarySport ? (sportRoleLabel(primarySport) ?? "Position (optional)") : "Position (optional)"}
            <select
              value={position}
              onChange={(event) => setPosition(event.target.value)}
              className={`${inputClass} normal-case tracking-normal`}
            >
              <option value="">Not recorded</option>
              {positionChoices.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="space-y-1 text-xs uppercase tracking-wider text-muted">
          Home state (optional)
          <select
            value={homeState}
            onChange={(event) => setHomeState(event.target.value)}
            className={`${inputClass} normal-case tracking-normal`}
          >
            <option value="">Not recorded</option>
            {US_STATE_OPTIONS.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs uppercase tracking-wider text-muted">
          Level
          <select
            value={classification}
            onChange={(event) =>
              setClassification(event.target.value as SetupClassification)
            }
            className={`${inputClass} normal-case tracking-normal`}
          >
            {CLASSIFICATION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {needsGuardianAck ? (
        <label className="flex min-h-11 items-start gap-2 text-sm text-white/90">
          <input
            type="checkbox"
            className="mt-0.5 h-11 w-11 shrink-0 accent-gold"
            checked={guardianAcknowledged}
            onChange={(event) => setGuardianAcknowledged(event.target.checked)}
          />
          <span>
            A parent or guardian supervises this high-school athlete profile.
          </span>
        </label>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 rounded-sm border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          {pending ? "Saving…" : "Save identity"}
        </button>
        {message ? (
          <p
            role={message.kind === "error" ? "alert" : "status"}
            aria-live="polite"
            className={
              message.kind === "ok"
                ? "text-sm text-emerald-300"
                : "text-sm text-red-300"
            }
          >
            {message.text}
          </p>
        ) : null}
      </div>

      <p className="text-xs text-muted">
        These are your account facts, saved to your athlete record. Sign-in and
        password live in account settings.
      </p>
    </form>
  );
}
