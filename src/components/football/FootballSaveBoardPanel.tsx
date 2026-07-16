"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GlowButton } from "@/components/ui/GlowButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  canSaveFootballBoard,
  clearAnonymousFootballSessionId,
  recordFootballSaveConsent,
} from "@/lib/football-lead-magnet/anonymous-store";
import { trackFootballEvent } from "@/lib/football-lead-magnet/analytics";
import { writeStoredRecruitingSessionId } from "@/lib/recruiting-board/session-resume-client";
import { acknowledgeGuardianPath } from "@/lib/progressive-profile/profile-state";
import {
  readProgressiveProfileState,
  writeProgressiveProfileState,
} from "@/lib/progressive-profile/profile-store-client";
import type { FootballGamePlanResult } from "@/lib/football-lead-magnet/types";
import type { AgeGateValue } from "@/lib/privacy/types";
import {
  PLACEHOLDER_PRIVACY_VERSION,
  PLACEHOLDER_TERMS_VERSION,
  PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
  type LegalDocumentsStatus,
} from "@/lib/privacy/legal-documents";
import {
  getLegalOnboardingStatusAction,
} from "@/app/actions/privacy-actions";
import { claimAndSaveFootballBoardAction } from "@/app/actions/ownership-actions";
import {
  clearClaimTokenForSession,
  readClaimTokenForSession,
} from "@/lib/auth/claim-token-client";
import { useAuth, SignInButton } from "@clerk/nextjs";

interface FootballSaveBoardPanelProps {
  plan: FootballGamePlanResult;
}

/**
 * Save Board requires Clerk sign-in + single-use claim token.
 * Anonymous preview remains available without saving.
 */
export function FootballSaveBoardPanel({ plan }: FootballSaveBoardPanelProps) {
  const router = useRouter();
  const { isSignedIn, isLoaded } = useAuth();
  const [unlockAcknowledged, setUnlockAcknowledged] = useState(false);
  const [guardianAcknowledged, setGuardianAcknowledged] = useState(() => {
    if (!plan.youthPath) return false;
    return Boolean(
      readProgressiveProfileState(plan.sessionId).extras.guardianPathAcknowledged,
    );
  });
  const [privacyNoticeAcknowledged, setPrivacyNoticeAcknowledged] =
    useState(false);
  const [termsAcknowledged, setTermsAcknowledged] = useState(false);
  const [noMassOutreachAcknowledged, setNoMassOutreachAcknowledged] =
    useState(false);
  const [ageGate, setAgeGate] = useState<AgeGateValue | "">("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [, startTransition] = useTransition();
  const [legalStatus, setLegalStatus] = useState<LegalDocumentsStatus | null>(
    null,
  );
  const [legalReady, setLegalReady] = useState(false);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [privacyVersion, setPrivacyVersion] = useState<string>(
    PLACEHOLDER_PRIVACY_VERSION,
  );
  const [termsVersion, setTermsVersion] = useState<string>(
    PLACEHOLDER_TERMS_VERSION,
  );
  const [pendingLegalReview, setPendingLegalReview] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void getLegalOnboardingStatusAction().then((status) => {
      if (cancelled) return;
      setPrivacyVersion(status.privacyVersion);
      setTermsVersion(status.termsVersion);
      setPendingLegalReview(status.pendingLegalReview);
      setLegalReady(status.privateOnboardingAllowed);
      setStatusLoaded(true);
      if (status.mode === "configured") {
        setLegalStatus({
          ready: true,
          mode: "configured",
          privacyVersion: status.privacyVersion,
          termsVersion: status.termsVersion,
          approvedAt: "configured",
          approvedBy: "configured",
        });
      } else {
        setLegalStatus({
          ready: false,
          mode: "pending_legal_review",
          privacyVersion: PLACEHOLDER_PRIVACY_VERSION,
          termsVersion: PLACEHOLDER_TERMS_VERSION,
          missing: [],
          reason: status.message,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSave() {
    setError(null);
    if (!noMassOutreachAcknowledged) {
      setError("Confirm you understand we never auto-send outreach.");
      return;
    }

    if (!legalReady) {
      setError(PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE);
      return;
    }

    const gate = canSaveFootballBoard({
      unlockAcknowledged,
      youthPath: plan.youthPath,
      guardianAcknowledged,
      ageGate: ageGate || null,
      termsAcknowledged,
      privacyNoticeAcknowledged,
      acknowledgedPrivacyVersion: privacyVersion,
      acknowledgedTermsVersion: termsVersion,
      legalStatus:
        legalStatus ??
        ({
          ready: false,
          mode: "pending_legal_review",
          privacyVersion: PLACEHOLDER_PRIVACY_VERSION,
          termsVersion: PLACEHOLDER_TERMS_VERSION,
          missing: [],
          reason: "Legal status loading",
        } satisfies LegalDocumentsStatus),
      isProduction: !legalReady,
    });
    if (!gate.ok) {
      setError(gate.reason);
      return;
    }

    setSaving(true);
    trackFootballEvent("board_save_started", {
      readiness: plan.readiness,
      youthPath: plan.youthPath,
      hasConsent: true,
      guardianAcknowledged,
    });

    try {
      if (!isSignedIn) {
        setError("Sign in to save your board to your account.");
        setSaving(false);
        return;
      }

      const claimToken = readClaimTokenForSession(plan.sessionId);
      if (!claimToken) {
        setError(
          "Save link missing. Rebuild your game plan, then save while signed in.",
        );
        setSaving(false);
        return;
      }

      const serverResult = await claimAndSaveFootballBoardAction({
        sessionId: plan.sessionId,
        claimToken,
        youthPath: plan.youthPath,
        guardianAcknowledged,
        unlockAcknowledged: true,
        termsAcknowledged: true,
        privacyNoticeAcknowledged: true,
        ageGate: ageGate as AgeGateValue,
        privacyVersion,
        termsVersion,
      });

      if (!serverResult.success) {
        if ("requiresAuth" in serverResult && serverResult.requiresAuth) {
          setError("Sign in to save your board to your account.");
        } else {
          setError(serverResult.error);
        }
        setSaving(false);
        return;
      }

      // Consent is recorded server-side during claim; keep local UX markers.
      recordFootballSaveConsent({
        sessionId: plan.sessionId,
        youthPath: plan.youthPath,
        guardianAcknowledged,
        unlockAcknowledged: true,
        ageGate: ageGate as AgeGateValue,
        privacyVersion: serverResult.privacyVersion,
        termsVersion: serverResult.termsVersion,
        termsAcknowledged: true,
        privacyNoticeAcknowledged: true,
      });

      if (plan.youthPath && guardianAcknowledged) {
        const state = readProgressiveProfileState(plan.sessionId);
        writeProgressiveProfileState(
          acknowledgeGuardianPath(state, new Date()),
        );
      }

      writeStoredRecruitingSessionId(plan.sessionId);
      clearAnonymousFootballSessionId();
      clearClaimTokenForSession(plan.sessionId);

      trackFootballEvent("board_saved", {
        readiness: plan.readiness,
        youthPath: plan.youthPath,
        hasConsent: true,
        guardianAcknowledged,
        previewCount: plan.targetPreview.length,
      });

      startTransition(() => {
        router.push(
          `/dashboard/recruiting-board/board?session=${encodeURIComponent(plan.sessionId)}`,
        );
      });
    } catch {
      setError("Could not save your board. Try again.");
      setSaving(false);
    }
  }

  return (
    <GlassPanel className="space-y-4 border border-gold/25 bg-gold/5 p-5">
      <div className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Save your board · Private beta
        </p>
        <h3 className="font-display text-xl text-white">Keep this work and unlock the full plan</h3>
        <p className="text-sm text-muted">
          Saving links this board to your signed-in Athlete Houze account.
          Your anonymous game-plan preview stays available without saving. See{" "}
          <Link href="/privacy" className="text-electric hover:underline">
            Privacy
          </Link>{" "}
          ({privacyVersion}) and{" "}
          <Link href="/terms" className="text-electric hover:underline">
            Terms
          </Link>{" "}
          ({termsVersion}).
        </p>
        {isLoaded && !isSignedIn ? (
          <p className="rounded-sm border border-electric/30 bg-electric/10 p-3 text-sm text-white/90">
            Sign in is required to save.{" "}
            <SignInButton mode="modal">
              <button type="button" className="text-electric underline">
                Sign in
              </button>
            </SignInButton>{" "}
            first, then complete the checkboxes below.
          </p>
        ) : null}
        {pendingLegalReview ? (
          <p className="rounded-sm border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-50">
            Privacy and Terms notices are pending legal review. Private profile saving stays
            closed in production until operator-configured document versions are set. This is
            not a compliance claim.
          </p>
        ) : null}
        {!legalReady ? (
          <p className="rounded-sm border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-100">
            {PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE}
          </p>
        ) : null}
      </div>

      <div>
        <p className="text-xs uppercase tracking-wider text-muted">What saving unlocks</p>
        <ul className="mt-2 space-y-1.5 text-sm text-white/90">
          {plan.saveUnlocks.map((item) => (
            <li key={item}>· {item}</li>
          ))}
        </ul>
      </div>

      <label className="block space-y-1 text-sm text-white/90">
        <span className="text-muted">Age attestation (product gate — not legal advice)</span>
        <select
          className="mt-1 w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
          value={ageGate}
          onChange={(e) => setAgeGate(e.target.value as AgeGateValue | "")}
        >
          <option value="">Select…</option>
          <option value="thirteen_plus">I am 13 or older (or guardian for 13+)</option>
          <option value="under_thirteen">Under 13</option>
          <option value="prefer_not">Prefer not to say</option>
        </select>
      </label>

      {ageGate === "under_thirteen" ? (
        <p className="rounded-sm border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-50">
          Under-13 self-service saving is unavailable. A parent/guardian can submit a{" "}
          <Link href="/privacy/request" className="text-electric hover:underline">
            privacy request
          </Link>{" "}
          instead. Counsel-approved under-13 handling is not configured in-product.
        </p>
      ) : null}

      <label className="flex cursor-pointer items-start gap-3 text-sm text-white/90">
        <input
          type="checkbox"
          className="mt-1"
          checked={unlockAcknowledged}
          onChange={(e) => setUnlockAcknowledged(e.target.checked)}
        />
        <span>I understand what saving unlocks and that this is draft-only tools, not auto-outreach.</span>
      </label>

      <label className="flex cursor-pointer items-start gap-3 text-sm text-white/90">
        <input
          type="checkbox"
          className="mt-1"
          checked={privacyNoticeAcknowledged}
          onChange={(e) => setPrivacyNoticeAcknowledged(e.target.checked)}
        />
        <span>
          I have reviewed the current{" "}
          <Link href="/privacy" className="text-electric hover:underline">
            Privacy notice
          </Link>{" "}
          (version {privacyVersion}).
        </span>
      </label>

      <label className="flex cursor-pointer items-start gap-3 text-sm text-white/90">
        <input
          type="checkbox"
          className="mt-1"
          checked={termsAcknowledged}
          onChange={(e) => setTermsAcknowledged(e.target.checked)}
        />
        <span>
          I have reviewed the current{" "}
          <Link href="/terms" className="text-electric hover:underline">
            Terms
          </Link>{" "}
          (version {termsVersion}).
        </span>
      </label>

      <label className="flex cursor-pointer items-start gap-3 text-sm text-white/90">
        <input
          type="checkbox"
          className="mt-1"
          checked={noMassOutreachAcknowledged}
          onChange={(e) => setNoMassOutreachAcknowledged(e.target.checked)}
        />
        <span>
          I will not use Athlete Houze for mass email/SMS. Contact is individual and
          human-reviewed only.
        </span>
      </label>

      {plan.youthPath ? (
        <label className="flex cursor-pointer items-start gap-3 rounded-sm border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-50">
          <input
            type="checkbox"
            className="mt-1"
            checked={guardianAcknowledged}
            onChange={(e) => setGuardianAcknowledged(e.target.checked)}
          />
          <span>
            Parent/guardian path: I am the athlete or a parent/guardian helping, and a
            parent/guardian will review this board before outreach. We do not collect
            parent phone or email here.
          </span>
        </label>
      ) : null}

      {error ? <p className="text-sm text-red-300">{error}</p> : null}

      <GlowButton
        type="button"
        onClick={() => {
          void handleSave();
        }}
        disabled={saving || !statusLoaded || !legalReady || (isLoaded && !isSignedIn)}
        className="min-h-12 w-full px-4 py-3 text-sm sm:w-auto"
      >
        {saving
          ? "Saving…"
          : !statusLoaded
            ? "Checking document status…"
            : isLoaded && !isSignedIn
              ? "Sign in to save"
              : "Save board & continue"}
      </GlowButton>
    </GlassPanel>
  );
}
