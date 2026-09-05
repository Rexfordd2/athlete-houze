"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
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
  LEGAL_CONFIGURATION_ERROR_CODE,
} from "@/lib/privacy/legal-configuration-error";
import {
  PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
  type LegalDocumentsStatus,
} from "@/lib/privacy/legal-documents";
import {
  deriveSaveBoardLegalUiState,
  normalizeLegalOnboardingStatusResult,
  retryableLegalStatusError,
  type LegalOnboardingStatusResult,
} from "@/lib/privacy/legal-onboarding-status";
import {
  clearClaimTokenForSession,
  readClaimTokenForSession,
} from "@/lib/auth/claim-token-client";
import { useAuth } from "@clerk/nextjs";
import { buildAuthEntryHref } from "@/lib/auth/safe-redirect";

/** Lightweight claim transport — avoids football Server Action CPU module graph. */
const CLAIM_SAVE_URL = "/api/ownership/claim-save";
/** Lightweight status transport — avoids football Server Action module graph. */
const LEGAL_STATUS_URL = "/api/football/legal-status";

interface FootballSaveBoardPanelProps {
  plan: FootballGamePlanResult;
}

/**
 * Save Board requires Clerk sign-in + single-use claim token.
 * Anonymous preview remains available without saving.
 * Legal status loading always terminates (ready | action_required | retryable_error).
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
  const [serverStatus, setServerStatus] =
    useState<LegalOnboardingStatusResult | null>(null);
  const [awaitingStatus, setAwaitingStatus] = useState(true);
  const [statusRequestKey, setStatusRequestKey] = useState(0);
  const inFlightRef = useRef(0);
  const authIdentityKey = `${isLoaded ? "loaded" : "loading"}:${isSignedIn ? "in" : "out"}`;

  const loadStatus = useCallback(async (requestId: number) => {
    try {
      const response = await fetch(LEGAL_STATUS_URL, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (inFlightRef.current !== requestId) return;
      if (!response.ok && response.status !== 429) {
        setServerStatus(
          retryableLegalStatusError("legal_status_transport_failed"),
        );
        return;
      }
      const raw: unknown = await response.json();
      if (inFlightRef.current !== requestId) return;
      setServerStatus(normalizeLegalOnboardingStatusResult(raw));
    } catch {
      if (inFlightRef.current !== requestId) return;
      setServerStatus(retryableLegalStatusError("legal_status_transport_failed"));
    } finally {
      if (inFlightRef.current === requestId) {
        setAwaitingStatus(false);
      }
    }
  }, []);

  useEffect(() => {
    // Wait for Clerk client to settle after redirect so the first status check
    // is not abandoned by an immediate remount, and auth transitions refresh once.
    if (!isLoaded) return;

    const requestId = inFlightRef.current + 1;
    inFlightRef.current = requestId;

    // Defer state updates out of the synchronous effect body (React compiler lint).
    void Promise.resolve().then(() => {
      if (inFlightRef.current !== requestId) return;
      setAwaitingStatus(true);
      setError(null);
      void loadStatus(requestId);
    });
  }, [isLoaded, authIdentityKey, statusRequestKey, loadStatus]);

  const ui = deriveSaveBoardLegalUiState(
    !isLoaded || awaitingStatus ? null : serverStatus,
    {
      ageGate,
      termsAcknowledged,
      privacyNoticeAcknowledged,
      youthPath: plan.youthPath,
      guardianAcknowledged,
      unlockAcknowledged,
      noMassOutreachAcknowledged,
      isSignedIn: Boolean(isSignedIn),
      isAuthLoaded: Boolean(isLoaded),
    },
  );

  const privacyVersion =
    ui.phase === "loading" || ui.phase === "retryable_error"
      ? ""
      : ui.privacyVersion;
  const termsVersion =
    ui.phase === "loading" || ui.phase === "retryable_error"
      ? ""
      : ui.termsVersion;
  const pendingLegalReview =
    ui.phase === "loading" || ui.phase === "retryable_error"
      ? false
      : ui.pendingLegalReview;
  const legalReady = serverStatus?.state === "ready";
  const statusLoaded = ui.statusLoaded;

  const legalStatus: LegalDocumentsStatus | null =
    serverStatus?.state === "ready" && serverStatus.mode === "configured"
      ? {
          ready: true,
          mode: "configured",
          privacyVersion: serverStatus.privacyVersion,
          termsVersion: serverStatus.termsVersion,
          approvedAt: "configured",
          approvedBy: "configured",
        }
        : serverStatus
        ? {
            ready: false,
            mode: "pending_legal_review",
            privacyVersion: "",
            termsVersion: "",
            missing: [],
            reason:
              serverStatus.state === "retryable_error"
                ? serverStatus.message
                : serverStatus.message,
            code: LEGAL_CONFIGURATION_ERROR_CODE,
          }
        : null;

  function retryStatus() {
    setStatusRequestKey((value) => value + 1);
  }

  async function handleSave() {
    setError(null);
    if (!ui.canSubmitClaim || ui.phase !== "ready") {
      if (ui.phase === "retryable_error") {
        setError(ui.message);
      } else if (ui.phase === "action_required") {
        setError(ui.message);
      } else if (!statusLoaded) {
        setError("Document status is still loading. Wait or retry.");
      } else {
        setError(PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE);
      }
      return;
    }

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
          privacyVersion: "",
          termsVersion: "",
          missing: [],
          reason: "Legal status loading",
          code: LEGAL_CONFIGURATION_ERROR_CODE,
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

      const claimResponse = await fetch(CLAIM_SAVE_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({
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
        }),
      });

      const responseText = await claimResponse.text();
      if (
        claimResponse.status === 503 ||
        /Error 1102|Worker exceeded resource limits|CPU time limit exceeded/i.test(
          responseText,
        )
      ) {
        setError("Could not save your board. Try again.");
        setSaving(false);
        return;
      }

      let serverResult: {
        success: boolean;
        error?: string;
        requiresAuth?: boolean;
        privacyVersion?: string;
        termsVersion?: string;
        sessionId?: string;
      };
      try {
        serverResult = JSON.parse(responseText) as typeof serverResult;
      } catch {
        setError("Could not save your board. Try again.");
        setSaving(false);
        return;
      }

      if (!serverResult.success) {
        if (serverResult.requiresAuth || claimResponse.status === 401) {
          setError("Sign in to save your board to your account.");
        } else {
          setError(serverResult.error ?? "Could not save your board. Try again.");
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
        privacyVersion: serverResult.privacyVersion ?? privacyVersion,
        termsVersion: serverResult.termsVersion ?? termsVersion,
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

  const ctaLabel =
    saving
      ? "Saving…"
      : ui.phase === "loading"
        ? "Checking document status…"
        : ui.phase === "retryable_error"
          ? "Retry document status"
          : ui.ctaLabel;

  const ctaDisabled =
    saving ||
    ui.phase === "loading" ||
    (ui.phase !== "retryable_error" && !ui.canSubmitClaim);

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
          </Link>
          {privacyVersion ? ` (${privacyVersion})` : ""} and{" "}
          <Link href="/terms" className="text-electric hover:underline">
            Terms
          </Link>
          {termsVersion ? ` (${termsVersion})` : ""}.
        </p>
        {isLoaded && !isSignedIn ? (
          <div className="space-y-3 rounded-sm border border-electric/30 bg-electric/10 p-3 text-sm text-white/90">
            <p>
              Create an account to save your board and unlock your private
              athlete dashboard. Your game-plan preview stays available without
              saving.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href={buildAuthEntryHref("sign-up", "/football")}
                className="inline-flex min-h-11 items-center justify-center rounded-sm bg-gradient-to-r from-gold to-gold-dark px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-carbon focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                Create account to save your board
              </Link>
              <p className="text-sm text-white/80">
                Already have an account?{" "}
                <Link
                  href={buildAuthEntryHref("sign-in", "/football")}
                  className="text-electric underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                >
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        ) : null}
        {pendingLegalReview ? (
          <p className="rounded-sm border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-50">
            Approved Privacy and Terms documents are not configured for this deployment.
            Private profile saving stays closed in production until operator-approved policy
            documents are available. This is not a compliance claim.
          </p>
        ) : null}
        {serverStatus?.state === "action_required" &&
        serverStatus.requiredStep === "other_supported_requirement" ? (
          <p className="rounded-sm border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-100">
            {PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE}
          </p>
        ) : null}
        {ui.phase === "retryable_error" ? (
          <p className="rounded-sm border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-100">
            {ui.message}
          </p>
        ) : null}
        {ui.phase === "action_required" &&
        ui.requiredStep !== "other_supported_requirement" ? (
          <p className="rounded-sm border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-50">
            {ui.message}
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
          {privacyVersion ? ` (version ${privacyVersion})` : ""}.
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
          {termsVersion ? ` (version ${termsVersion})` : ""}.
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
          if (ui.phase === "retryable_error") {
            retryStatus();
            return;
          }
          void handleSave();
        }}
        disabled={ctaDisabled}
        className="min-h-12 w-full px-4 py-3 text-sm sm:w-auto"
      >
        {ctaLabel}
      </GlowButton>
    </GlassPanel>
  );
}
