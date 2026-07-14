"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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

interface FootballSaveBoardPanelProps {
  plan: FootballGamePlanResult;
}

/**
 * Save-board conversion uses the existing recruiting-board session resume key
 * (device-local session id). No new auth stack — we do not invent insecure login.
 */
export function FootballSaveBoardPanel({ plan }: FootballSaveBoardPanelProps) {
  const router = useRouter();
  const [unlockAcknowledged, setUnlockAcknowledged] = useState(false);
  const [guardianAcknowledged, setGuardianAcknowledged] = useState(() => {
    if (!plan.youthPath) return false;
    return Boolean(
      readProgressiveProfileState(plan.sessionId).extras.guardianPathAcknowledged,
    );
  });
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function handleSave() {
    setError(null);
    if (!privacyAcknowledged) {
      setError("Confirm you understand we never auto-send outreach.");
      return;
    }

    const gate = canSaveFootballBoard({
      unlockAcknowledged,
      youthPath: plan.youthPath,
      guardianAcknowledged,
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
      recordFootballSaveConsent({
        sessionId: plan.sessionId,
        youthPath: plan.youthPath,
        guardianAcknowledged,
        unlockAcknowledged: true,
      });

      if (plan.youthPath && guardianAcknowledged) {
        const state = readProgressiveProfileState(plan.sessionId);
        writeProgressiveProfileState(
          acknowledgeGuardianPath(state, new Date()),
        );
      }

      // Existing production “auth” for boards: durable session id + local resume.
      writeStoredRecruitingSessionId(plan.sessionId);
      clearAnonymousFootballSessionId();

      trackFootballEvent("board_saved", {
        readiness: plan.readiness,
        youthPath: plan.youthPath,
        hasConsent: true,
        guardianAcknowledged,
        previewCount: plan.targetPreview.length,
      });

      router.push(
        `/dashboard/recruiting-board/board?session=${encodeURIComponent(plan.sessionId)}`,
      );
    } catch {
      setError("Could not save your board on this device. Try again.");
      setSaving(false);
    }
  }

  return (
    <GlassPanel className="space-y-4 border border-gold/25 bg-gold/5 p-5">
      <div className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Save your board
        </p>
        <h3 className="font-display text-xl text-white">Keep this work and unlock the full plan</h3>
        <p className="text-sm text-muted">
          Saving uses Athlete Houze’s existing recruiting-board session on this device —
          not a new password system. Your anonymous game-plan session is preserved and
          promoted into the Recruiting Board.
        </p>
      </div>

      <div>
        <p className="text-xs uppercase tracking-wider text-muted">What saving unlocks</p>
        <ul className="mt-2 space-y-1.5 text-sm text-white/90">
          {plan.saveUnlocks.map((item) => (
            <li key={item}>· {item}</li>
          ))}
        </ul>
      </div>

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
          checked={privacyAcknowledged}
          onChange={(e) => setPrivacyAcknowledged(e.target.checked)}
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
        onClick={handleSave}
        disabled={saving}
        className="min-h-12 w-full px-4 py-3 text-sm sm:w-auto"
      >
        {saving ? "Saving…" : "Save board & continue"}
      </GlowButton>
    </GlassPanel>
  );
}
