"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SignOutButton } from "@clerk/nextjs";
import { GlowButton } from "@/components/ui/GlowButton";
import { createAthleteProfileAction } from "@/app/actions/setup-athlete-actions";
import { readAnonymousFootballSessionId } from "@/lib/football-lead-magnet/anonymous-store";
import { readClaimTokenForSession } from "@/lib/auth/claim-token-client";
import { readStoredRecruitingSessionId } from "@/lib/recruiting-board/session-resume-client";
import {
  PLACEHOLDER_PRIVACY_VERSION,
  PLACEHOLDER_TERMS_VERSION,
} from "@/lib/privacy/legal-documents";

const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA",
  "KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ",
  "NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT",
  "VA","WA","WV","WI","WY","DC",
] as const;

type ParticipantSetupPanelProps = {
  privacyVersion: string;
  termsVersion: string;
  legalReady: boolean;
  hasOwnedAthlete: boolean;
};

/**
 * Participant onboarding for signed-in users without athlete ownership.
 * Adult athlete_self only in this preview path.
 */
export function ParticipantSetupPanel({
  privacyVersion,
  termsVersion,
  legalReady,
  hasOwnedAthlete,
}: ParticipantSetupPanelProps) {
  const router = useRouter();
  const [pendingBoard] = useState(() => {
    if (typeof window === "undefined") return false;
    const sessionId =
      readAnonymousFootballSessionId() || readStoredRecruitingSessionId();
    if (!sessionId) return false;
    return Boolean(readClaimTokenForSession(sessionId));
  });
  const [displayName, setDisplayName] = useState("");
  const [relationshipIntent, setRelationshipIntent] = useState<
    "athlete_self" | "parent_or_guardian"
  >("athlete_self");
  const [primarySport, setPrimarySport] = useState<"football" | "other">(
    "football",
  );
  const [footballPosition, setFootballPosition] = useState("");
  const [gradYear, setGradYear] = useState(
    String(new Date().getUTCFullYear() + 1),
  );
  const [state, setState] = useState("");
  const [legalAcknowledged, setLegalAcknowledged] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (hasOwnedAthlete) {
      router.replace("/dashboard");
    }
  }, [hasOwnedAthlete, router]);

  const privacyLabel = privacyVersion || PLACEHOLDER_PRIVACY_VERSION;
  const termsLabel = termsVersion || PLACEHOLDER_TERMS_VERSION;

  function onCreateProfile() {
    setError(null);
    if (relationshipIntent !== "athlete_self") {
      setError(
        "Parent or guardian onboarding is coming next. For this preview, create an account as the adult athlete.",
      );
      return;
    }
    startTransition(async () => {
      const result = await createAthleteProfileAction({
        displayName,
        relationshipIntent: "athlete_self",
        classification: "adult",
        primarySport,
        footballPosition: footballPosition || null,
        gradYear: Number(gradYear),
        state: state || null,
        legalAcknowledged: true as const,
      });
      if (!result.success) {
        if (result.requiresAuth) {
          router.push("/sign-in?redirect=%2Fdashboard%2Fsetup");
          return;
        }
        setError(result.error);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Private beta · Participant setup
        </p>
        <h1 className="font-display text-2xl text-white sm:text-3xl">
          Welcome to Athlete Houze
        </h1>
        <p className="text-sm text-muted sm:text-base">
          Create or connect your athlete profile to unlock your private
          dashboard, recruiting board, progress tools, passport, journey and
          support-team features.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {pendingBoard ? (
          <Link href="/football">
            <GlowButton type="button" className="min-h-11 px-4 py-2 text-sm">
              Claim my recruiting board
            </GlowButton>
          </Link>
        ) : null}
        {!showForm ? (
          <GlowButton
            type="button"
            className="min-h-11 px-4 py-2 text-sm"
            onClick={() => setShowForm(true)}
          >
            {pendingBoard ? "Create athlete profile" : "Create athlete profile"}
          </GlowButton>
        ) : null}
        {hasOwnedAthlete ? (
          <Link href="/dashboard">
            <GlowButton type="button" className="min-h-11 px-4 py-2 text-sm">
              Continue to my dashboard
            </GlowButton>
          </Link>
        ) : null}
        <Link
          href="/football"
          className="inline-flex min-h-11 items-center text-sm text-electric hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Build football recruiting board
        </Link>
      </div>

      {showForm ? (
        <form
          className="space-y-4 border-t border-white/10 pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!legalAcknowledged) {
              setError("Please acknowledge Privacy and Terms to continue.");
              return;
            }
            onCreateProfile();
          }}
        >
          <p className="text-sm text-muted">
            This preview path is for adult athletes creating their own profile.
            Parent or guardian setup is coming next — we will not invent
            incorrect ownership records.
          </p>

          <label className="block space-y-1 text-sm text-white/90">
            <span className="text-muted">Athlete display name</span>
            <input
              required
              maxLength={120}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
              autoComplete="nickname"
            />
          </label>

          <fieldset className="space-y-2 text-sm text-white/90">
            <legend className="text-muted">Your relationship</legend>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="relationship"
                checked={relationshipIntent === "athlete_self"}
                onChange={() => setRelationshipIntent("athlete_self")}
              />
              I am the athlete
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="relationship"
                checked={relationshipIntent === "parent_or_guardian"}
                onChange={() => setRelationshipIntent("parent_or_guardian")}
              />
              I am the parent or guardian
            </label>
          </fieldset>

          {relationshipIntent === "parent_or_guardian" ? (
            <p className="rounded-sm border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-50">
              Parent or guardian onboarding is coming next. For now, only adult
              athletes can create a self-owned profile in this preview.
            </p>
          ) : null}

          <label className="block space-y-1 text-sm text-white/90">
            <span className="text-muted">Classification</span>
            <select
              className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
              value="adult"
              disabled
            >
              <option value="adult">Adult athlete (18+)</option>
            </select>
          </label>

          <label className="block space-y-1 text-sm text-white/90">
            <span className="text-muted">Primary sport</span>
            <select
              className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
              value={primarySport}
              onChange={(e) =>
                setPrimarySport(e.target.value as "football" | "other")
              }
            >
              <option value="football">Football</option>
              <option value="other">Other</option>
            </select>
          </label>

          {primarySport === "football" ? (
            <label className="block space-y-1 text-sm text-white/90">
              <span className="text-muted">Football position (optional)</span>
              <input
                maxLength={40}
                value={footballPosition}
                onChange={(e) => setFootballPosition(e.target.value)}
                className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
                placeholder="e.g. WR, QB, LB"
              />
            </label>
          ) : null}

          <label className="block space-y-1 text-sm text-white/90">
            <span className="text-muted">Graduation year</span>
            <input
              required
              inputMode="numeric"
              pattern="\d{4}"
              value={gradYear}
              onChange={(e) => setGradYear(e.target.value)}
              className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
            />
          </label>

          <label className="block space-y-1 text-sm text-white/90">
            <span className="text-muted">State (optional)</span>
            <select
              className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
              value={state}
              onChange={(e) => setState(e.target.value)}
            >
              <option value="">Select…</option>
              {US_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          {!legalReady ? (
            <p className="rounded-sm border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-50">
              Privacy and Terms notices are pending legal review. Profile
              creation may stay closed in production until operator-configured
              document versions are set.
            </p>
          ) : null}

          <label className="flex min-h-11 items-start gap-2 text-sm text-white/90">
            <input
              type="checkbox"
              className="mt-1"
              checked={legalAcknowledged}
              onChange={(e) => setLegalAcknowledged(e.target.checked)}
              required
            />
            <span>
              I acknowledge the{" "}
              <Link href="/privacy" className="text-electric hover:underline">
                Privacy
              </Link>{" "}
              ({privacyLabel}) and{" "}
              <Link href="/terms" className="text-electric hover:underline">
                Terms
              </Link>{" "}
              ({termsLabel}) notices.
            </span>
          </label>

          {error ? (
            <p className="rounded-sm border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-100">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <GlowButton
              type="submit"
              disabled={
                pending ||
                relationshipIntent !== "athlete_self" ||
                !legalAcknowledged
              }
              className="min-h-11 px-4 py-2 text-sm"
            >
              {pending ? "Creating…" : "Create athlete profile"}
            </GlowButton>
            <button
              type="button"
              className="inline-flex min-h-11 items-center text-sm text-muted hover:text-white"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <div className="flex flex-wrap gap-4 border-t border-white/10 pt-4 text-sm">
        <SignOutButton redirectUrl="/football">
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
