"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SignOutButton } from "@clerk/nextjs";
import { GlowButton } from "@/components/ui/GlowButton";
import { persistAthleteSetupAction } from "@/app/actions/setup-athlete-actions";
import { readAnonymousFootballSessionId } from "@/lib/football-lead-magnet/anonymous-store";
import { readClaimTokenForSession } from "@/lib/auth/claim-token-client";
import { readStoredRecruitingSessionId } from "@/lib/recruiting-board/session-resume-client";
import { LEGAL_CONFIGURATION_ERROR_CODE } from "@/lib/privacy/legal-configuration-error";
import { PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE } from "@/lib/privacy/legal-documents";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import {
  CUSTOMER_SPORTS,
  sportExample,
  sportEvents,
  sportRoleLabel,
  type CustomerSportCode,
} from "@/lib/athlete-houze/customer-sports";
import {
  CLASSIFICATION_OPTIONS,
  PRIMARY_SPORT_OPTIONS,
  RELATIONSHIP_INTENT_OPTIONS,
  US_STATE_OPTIONS,
  positionsForSport,
  setupValidationMessage,
  validateCanonicalSetupPayload,
  type CanonicalSetupPrefill,
  type PrimarySport,
  type RelationshipIntent,
  type SetupClassification,
} from "@/lib/auth/canonical-setup-schema";

export type CanonicalSetupMode = "create" | "edit" | "consent_update" | "add_athlete";

type CanonicalSetupFormProps = {
  mode: CanonicalSetupMode;
  prefill: CanonicalSetupPrefill;
  continuePath?: string;
  privacyVersion: string;
  termsVersion: string;
  legalReady: boolean;
  privateOnboardingAllowed: boolean;
  legalConfigurationError: boolean;
  /** Signed-in account name; never used as a guardian's athlete name. */
  accountName?: string;
  canAddAthlete?: boolean;
};

function graduationYearOptions(): number[] {
  const current = new Date().getUTCFullYear();
  const years: number[] = [];
  for (let year = current - 1; year <= current + 10; year += 1) {
    years.push(year);
  }
  return years;
}

/**
 * Canonical Athlete Houze Setup — the only access-gating intake form.
 */
export function CanonicalSetupForm({
  mode,
  prefill,
  continuePath = "/dashboard",
  privacyVersion,
  termsVersion,
  legalReady,
  privateOnboardingAllowed,
  legalConfigurationError,
  accountName = "",
  canAddAthlete = false,
}: CanonicalSetupFormProps) {
  const router = useRouter();
  const pendingBoard = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("storage", onStoreChange);
      return () => window.removeEventListener("storage", onStoreChange);
    },
    () => {
      const sessionId =
        readAnonymousFootballSessionId() || readStoredRecruitingSessionId();
      if (!sessionId) return false;
      return Boolean(readClaimTokenForSession(sessionId));
    },
    () => false,
  );
  const [relationshipIntent, setRelationshipIntent] = useState<RelationshipIntent>(
    prefill.relationshipIntent,
  );
  const [athleteName, setAthleteName] = useState(
    mode !== "edit" && prefill.relationshipIntent === "parent_or_guardian"
      ? ""
      : prefill.displayName,
  );
  const [classification, setClassification] = useState<SetupClassification>(
    prefill.classification,
  );
  const [primarySport, setPrimarySport] = useState<PrimarySport | "">(prefill.primarySport);
  const [additionalSports, setAdditionalSports] = useState<CustomerSportCode[]>(
    prefill.additionalSports,
  );
  const [position, setPosition] = useState(prefill.position ?? "");
  const [gradYear, setGradYear] = useState(String(prefill.gradYear));
  const [state, setState] = useState(prefill.state ?? "");
  const [guardianAcknowledged, setGuardianAcknowledged] = useState(false);
  const [legalAcknowledged, setLegalAcknowledged] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const positionChoices = useMemo(
    () => positionsForSport(primarySport),
    [primarySport],
  );
  const yearChoices = useMemo(() => graduationYearOptions(), []);
  const privacyLabel = legalReady ? privacyVersion : "";
  const termsLabel = legalReady ? termsVersion : "";
  const showLegal = privateOnboardingAllowed && !legalConfigurationError;
  const requireLegal =
    mode === "create" || mode === "consent_update" || mode === "add_athlete";
  const showIntake = mode !== "consent_update";
  const lockRelationship = mode === "edit" || mode === "add_athlete";
  const needsGuardianAck =
    showIntake &&
    relationshipIntent === "athlete_self" &&
    classification === "high_school";

  const heading =
    mode === "edit"
      ? "Edit Profile"
      : mode === "consent_update"
        ? "Privacy and Terms update"
        : mode === "add_athlete"
          ? "Add another athlete"
          : "Welcome to Athlete Houze";

  const submitLabel =
    pending
      ? mode === "consent_update"
        ? "Saving…"
        : mode === "edit"
          ? "Saving…"
          : "Creating…"
      : mode === "consent_update"
        ? "Accept updated notices"
        : mode === "edit"
          ? "Save Profile"
          : mode === "add_athlete"
            ? "Add Athlete"
            : "Create Athlete Profile";

  function onSubmit() {
    setError(null);
    if (requireLegal && !legalAcknowledged) {
      setError("Please acknowledge Privacy and Terms to continue.");
      return;
    }
    if (needsGuardianAck && !guardianAcknowledged) {
      setError(
        "High-school athletes need a parent/guardian path acknowledgment before creating a durable profile. Under-13 self-service is not available.",
      );
      return;
    }
    if (showIntake && !athleteName.trim()) {
      setError("Enter the athlete's name.");
      return;
    }
    if (showIntake && !primarySport) {
      setError("Choose your sport.");
      return;
    }

    const payload =
      mode === "consent_update"
        ? { intent: "consent_update" as const, legalAcknowledged: true as const }
        : {
            intent: "save_profile" as const,
            relationshipIntent,
            classification,
            primarySport,
            additionalSports,
            position: position || null,
            gradYear: Number(gradYear),
            state: state || null,
            guardianAcknowledged,
            legalAcknowledged: requireLegal ? legalAcknowledged : false,
            displayName: athleteName.trim(),
            addAthlete: mode === "add_athlete",
          };

    const parsed = validateCanonicalSetupPayload(payload);
    if (!parsed.success) {
      setError(setupValidationMessage(parsed.error));
      return;
    }

    startTransition(async () => {
      const result = await persistAthleteSetupAction(parsed.data);
      if (!result.success) {
        if (result.requiresAuth) {
          router.push("/sign-in?redirect=%2Fdashboard%2Fsetup");
          return;
        }
        if (result.code === LEGAL_CONFIGURATION_ERROR_CODE) {
          setError(result.error);
          return;
        }
        setError(result.error);
        return;
      }
      router.replace(continuePath);
    });
  }

  return (
    <div className="space-y-6" data-testid="canonical-setup-form" data-mode={mode}>
      <div className="space-y-3">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Private beta · Athlete Houze Setup
        </p>
        <h1 className="font-display text-2xl text-white sm:text-3xl">{heading}</h1>
        <p className="text-sm text-muted sm:text-base">
          {mode === "consent_update"
            ? "Your saved profile and team links are unchanged. Accept the current Privacy and Terms notices to continue."
            : mode === "edit"
              ? "Update your athlete profile. Optional fields can stay blank."
              : mode === "add_athlete"
                ? "Create a separate profile for another athlete in your family. Each athlete keeps their own Graph, shortlist, and drafts."
                : "Create your athlete profile to unlock Home, Athlete Graph, Autopilot, Intelligence, and Recruiting FitMap."}
        </p>
        {legalConfigurationError ? (
          <div className="text-left">
            <AthleteSurfaceState
              kind="legal"
              title="Private saving is paused"
              body={PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE}
            />
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-3">
        {pendingBoard ? (
          <Link href="/football">
            <GlowButton type="button" className="min-h-11 px-4 py-2 text-sm">
              Claim my recruiting board
            </GlowButton>
          </Link>
        ) : null}
        {mode === "edit" || mode === "add_athlete" ? (
          <Link href="/dashboard">
            <GlowButton type="button" variant="ghost" className="min-h-11 px-4 py-2 text-sm">
              Continue to my dashboard
            </GlowButton>
          </Link>
        ) : null}
        {mode === "edit" && canAddAthlete ? (
          <Link
            href="/dashboard/setup?add=athlete"
            className="inline-flex min-h-11 items-center text-sm text-electric hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Add another athlete
          </Link>
        ) : null}
        <Link
          href="/football"
          className="inline-flex min-h-11 items-center text-sm text-electric hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Build football recruiting board
        </Link>
      </div>

      <form
        className="space-y-4 border-t border-white/10 pt-5"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {showIntake ? (
          <>
            <fieldset className="space-y-2 text-sm text-white/90">
              <legend className="text-muted">Relationship</legend>
              {RELATIONSHIP_INTENT_OPTIONS.map((option) => (
                <label key={option.value} className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name="relationship"
                    checked={relationshipIntent === option.value}
                    disabled={lockRelationship}
                    onChange={() => {
                      setRelationshipIntent(option.value);
                      if (mode === "edit") return;
                      if (
                        option.value === "parent_or_guardian" &&
                        athleteName.trim() === accountName
                      ) {
                        setAthleteName("");
                      } else if (option.value === "athlete_self" && !athleteName.trim()) {
                        setAthleteName(accountName);
                      }
                    }}
                  />
                  {option.label}
                </label>
              ))}
            </fieldset>

            {relationshipIntent === "parent_or_guardian" ? (
              <p className="rounded-sm border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-50">
                You will be linked as the parent or guardian, not as the athlete.
              </p>
            ) : null}

            <label className="block space-y-1 text-sm text-white/90">
              <span className="text-muted">Athlete name</span>
              <input
                type="text"
                required
                maxLength={120}
                autoComplete={relationshipIntent === "athlete_self" ? "name" : "off"}
                className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
                value={athleteName}
                onChange={(e) => setAthleteName(e.target.value)}
              />
            </label>

            <label className="block space-y-1 text-sm text-white/90">
              <span className="text-muted">Classification</span>
              <select
                className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
                value={classification}
                onChange={(e) =>
                  setClassification(e.target.value as SetupClassification)
                }
              >
                {CLASSIFICATION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-sm text-white/90">
              <span className="text-muted">Primary sport</span>
              <select
                className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
                value={primarySport}
                onChange={(e) => {
                  const next = e.target.value as PrimarySport | "";
                  setPrimarySport(next);
                  setAdditionalSports((current) =>
                    current.filter((code) => code !== next),
                  );
                  setPosition("");
                }}
              >
                <option value="">Choose your sport</option>
                {PRIMARY_SPORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <p className="text-sm text-white/60">
              {sportEvents(primarySport).length > 0
                ? `Events for this sport: ${sportEvents(primarySport).join(", ")}.`
                : "Choose a sport to see its events."}{" "}
              {sportExample(primarySport) ??
                "Other sport records a sport that is not in the catalog yet. It is not labeled as football."}
            </p>

            <fieldset className="space-y-2">
              <legend className="text-sm text-muted">
                Additional sports (optional)
              </legend>
              <p className="text-xs text-white/50">
                Same athlete identity. These do not replace the primary sport.
              </p>
              {CUSTOMER_SPORTS.filter((sport) => sport.code !== primarySport).map(
                (sport) => (
                  <label
                    key={sport.code}
                    className="flex min-h-11 items-center gap-2 text-sm text-white/90"
                  >
                    <input
                      type="checkbox"
                      checked={additionalSports.includes(sport.code)}
                      onChange={(event) => {
                        setAdditionalSports((current) =>
                          event.target.checked
                            ? [...current, sport.code]
                            : current.filter((code) => code !== sport.code),
                        );
                      }}
                    />
                    {sport.label}
                  </label>
                ),
              )}
            </fieldset>

            <p className="rounded-sm border border-white/10 bg-white/[0.03] p-3 text-sm text-white/70">
              Parents and guardians use the relationship above. Coaches are
              invited later from the Parent/Coach Board. A coach can review
              shared work and cannot change this athlete&apos;s recruiting saves.
            </p>

            {positionChoices.length > 0 ? (
              <label className="block space-y-1 text-sm text-white/90">
                <span className="text-muted">
                  {sportRoleLabel(primarySport) ?? "Position (optional)"}
                </span>
                <select
                  className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                >
                  <option value="">Select…</option>
                  {positionChoices.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <label className="block space-y-1 text-sm text-white/90">
              <span className="text-muted">Graduation year</span>
              <select
                required
                className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
                value={gradYear}
                onChange={(e) => setGradYear(e.target.value)}
              >
                {yearChoices.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-sm text-white/90">
              <span className="text-muted">State (optional)</span>
              <select
                className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
                value={state}
                onChange={(e) => setState(e.target.value)}
              >
                <option value="">Select…</option>
                {US_STATE_OPTIONS.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>

            {needsGuardianAck ? (
              <label className="flex min-h-11 items-start gap-2 text-sm text-white/90">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={guardianAcknowledged}
                  onChange={(e) => setGuardianAcknowledged(e.target.checked)}
                />
                <span>
                  A parent or guardian will supervise this high-school athlete
                  profile. Under-13 self-service is not available.
                </span>
              </label>
            ) : null}
          </>
        ) : null}

        {!legalReady && !legalConfigurationError ? (
          <p className="rounded-sm border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-50">
            Privacy and Terms notices are not configured for private profile
            saving on this deployment.
          </p>
        ) : null}

        {showLegal && requireLegal ? (
          <label className="flex min-h-11 items-start gap-2 text-sm text-white/90">
            <input
              type="checkbox"
              className="mt-1"
              aria-label="I acknowledge the Privacy and Terms notices"
              checked={legalAcknowledged}
              onChange={(e) => setLegalAcknowledged(e.target.checked)}
              required={requireLegal}
            />
            <span>
              I acknowledge the{" "}
              <Link href="/privacy" className="text-electric hover:underline">
                Privacy
              </Link>
              {privacyLabel ? ` (${privacyLabel})` : ""} and{" "}
              <Link href="/terms" className="text-electric hover:underline">
                Terms
              </Link>
              {termsLabel ? ` (${termsLabel})` : ""} notices.
            </span>
          </label>
        ) : null}

        {error ? (
          <p
            className="rounded-sm border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-100"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        {privateOnboardingAllowed && !legalConfigurationError ? (
          <div className="flex flex-wrap gap-3">
            <GlowButton
              type="submit"
              disabled={pending || (requireLegal && !legalAcknowledged)}
              className="min-h-11 px-4 py-2 text-sm"
            >
              {submitLabel}
            </GlowButton>
          </div>
        ) : null}
      </form>

      <div className="flex flex-wrap gap-4 border-t border-white/10 pt-4 text-sm">
        <SignOutButton redirectUrl="/">
          <button
            type="button"
            className="text-muted hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Sign out
          </button>
        </SignOutButton>
        <Link
          href="/dashboard/auth-check"
          className="text-muted hover:text-electric focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Auth diagnostics
        </Link>
      </div>
    </div>
  );
}
