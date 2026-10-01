"use client";

import { useState, useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { DemoMutationNotice } from "@/components/deployment/DemoMutationNotice";
import {
  prepareDemoAction,
  recordDemoFeedbackAction,
  resetDemoDataAction,
  runDemoReadinessChecksAction,
} from "@/app/actions/demo-actions";
import { RESET_DEMO_CONFIRMATION } from "@/lib/demo/types";
import type { DemoAudience, DemoFeedbackSentiment } from "@/lib/demo/types";

interface DemoActionsProps {
  sessionKey: string;
  audience: DemoAudience;
  mutationsEnabled?: boolean;
  resetEnabled?: boolean;
}

export function DemoActions({
  sessionKey,
  audience,
  mutationsEnabled = true,
  resetEnabled = false,
}: DemoActionsProps) {
  const [pending, startTransition] = useTransition();
  const [resetConfirm, setResetConfirm] = useState("");
  const [feedbackNote, setFeedbackNote] = useState("");
  const [feedbackSentiment, setFeedbackSentiment] =
    useState<DemoFeedbackSentiment>("neutral");

  function runAction(action: () => Promise<{ success: boolean; error?: string }>) {
    startTransition(async () => {
      const result = await action();
      if (!result.success && result.error) {
        alert(result.error);
      }
    });
  }

  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Demo Actions
      </p>
      <p className="mt-2 text-sm text-muted">
        Explicit actions only — page render is read-only.
      </p>

      <DemoMutationNotice mutationsEnabled={mutationsEnabled} />

      <div className="mt-4 flex flex-wrap gap-2">
        <GlowButton
          disabled={pending || !mutationsEnabled}
          onClick={() => runAction(() => prepareDemoAction())}
        >
          Prepare Demo
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending || !mutationsEnabled}
          onClick={() =>
            runAction(() => runDemoReadinessChecksAction(sessionKey))
          }
        >
          Run Demo Readiness Checks
        </GlowButton>
      </div>

      <div className="mt-6 border-t border-white/10 pt-4">
        <p className="font-hud text-xs uppercase tracking-wider text-muted">
          Reset Demo Data
        </p>
        {!resetEnabled ? (
          <p className="mt-2 text-xs text-muted">
            Demo reset requires ENABLE_DEMO_RESET=true in addition to confirmation.
          </p>
        ) : (
          <p className="mt-1 text-xs text-muted">
            Type {RESET_DEMO_CONFIRMATION} to confirm scoped reset.
          </p>
        )}
        <input
          type="text"
          value={resetConfirm}
          onChange={(e) => setResetConfirm(e.target.value)}
          placeholder={RESET_DEMO_CONFIRMATION}
          disabled={!resetEnabled}
          className="mt-2 w-full rounded-sm border border-white/10 bg-black/30 px-3 py-2 text-sm text-white disabled:opacity-50"
        />
        <GlowButton
          variant="ghost"
          disabled={
            pending ||
            !mutationsEnabled ||
            !resetEnabled ||
            resetConfirm !== RESET_DEMO_CONFIRMATION
          }
          className="mt-2"
          onClick={() =>
            runAction(() => resetDemoDataAction(resetConfirm))
          }
        >
          Reset Demo Data
        </GlowButton>
      </div>

      <div className="mt-6 border-t border-white/10 pt-4">
        <p className="font-hud text-xs uppercase tracking-wider text-muted">
          Record Feedback Note
        </p>
        <select
          value={feedbackSentiment}
          onChange={(e) =>
            setFeedbackSentiment(e.target.value as DemoFeedbackSentiment)
          }
          disabled={!mutationsEnabled}
          className="mt-2 w-full rounded-sm border border-white/10 bg-black/30 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          <option value="positive">Positive</option>
          <option value="neutral">Neutral</option>
          <option value="concern">Concern</option>
          <option value="objection">Objection</option>
          <option value="feature_request">Feature Request</option>
        </select>
        <textarea
          value={feedbackNote}
          onChange={(e) => setFeedbackNote(e.target.value)}
          placeholder="Capture live demo feedback..."
          rows={3}
          disabled={!mutationsEnabled}
          className="mt-2 w-full rounded-sm border border-white/10 bg-black/30 px-3 py-2 text-sm text-white disabled:opacity-50"
        />
        <GlowButton
          variant="ghost"
          disabled={pending || !mutationsEnabled || !feedbackNote.trim()}
          className="mt-2"
          onClick={() => {
            const note = feedbackNote.trim();
            runAction(async () => {
              const result = await recordDemoFeedbackAction({
                sessionKey,
                audience,
                sentiment: feedbackSentiment,
                note,
              });
              if (result.success) {
                setFeedbackNote("");
              }
              return result;
            });
          }}
        >
          Record Feedback Note
        </GlowButton>
      </div>
    </GlassPanel>
  );
}
