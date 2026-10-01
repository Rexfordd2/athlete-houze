"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GlowButton } from "@/components/ui/GlowButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  generatePassportDraftAction,
  generateProofCardsAction,
  generateAssessmentReportAction,
  submitPassportForReviewAction,
  refreshPassportReadinessAction,
} from "@/app/actions/passport-actions";

interface PassportBuilderPanelProps {
  athleteId: string;
  passportId: string | null;
  status: string | null;
  approvalStatus: string | null;
  /** False when the caller may read the passport but not author it. */
  canManage: boolean;
  scoreStale: boolean;
}

type ActionResult = { success: boolean; error?: string };

/**
 * Authoring controls for the athlete's real passport. Every button calls a
 * server action that re-resolves the caller's relationship, so this component
 * only decides what to offer, never what is permitted.
 */
export function PassportBuilderPanel({
  athleteId,
  passportId,
  status,
  approvalStatus,
  canManage,
  scoreStale,
}: PassportBuilderPanelProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function run(label: string, action: () => Promise<ActionResult>) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await action();
      if (!result.success) {
        setError(result.error ?? `${label} failed`);
        return;
      }
      setNotice(`${label} complete.`);
      router.refresh();
    });
  }

  if (!canManage) {
    return (
      <GlassPanel>
        <h2 className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Passport authoring
        </h2>
        <p className="mt-3 text-sm text-muted">
          You can review this passport but not edit it. Passport content is
          authored by the athlete or an authorized operator.
        </p>
      </GlassPanel>
    );
  }

  return (
    <GlassPanel>
      <h2 className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Passport authoring
      </h2>
      <p className="mt-2 text-sm text-muted">
        Status: {status ?? "no draft yet"}. Nothing regenerates on its own — each
        step runs only when you choose it. Refreshing the draft rewrites the
        narrative and requires reviewer approval again. Updating the completeness
        score does not change approved wording.
      </p>
      {approvalStatus === "approved" ? (
        <p className="mt-2 text-xs text-amber-200">
          This draft is approved. Refreshing it will send it back for review.
          Use Update completeness score if you only need the current evidence
          counted.
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <GlowButton
          disabled={pending}
          onClick={() =>
            run(
              passportId ? "Draft refresh" : "Draft creation",
              () =>
                generatePassportDraftAction(athleteId, {
                  forceRegenerate: Boolean(passportId),
                }),
            )
          }
        >
          {passportId ? "Refresh draft" : "Create draft"}
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending || !passportId}
          onClick={() =>
            run("Completeness update", () =>
              refreshPassportReadinessAction(athleteId),
            )
          }
        >
          {scoreStale ? "Update completeness score" : "Recalculate score"}
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending || !passportId}
          onClick={() =>
            run("Proof card generation", () =>
              generateProofCardsAction(athleteId, passportId ?? undefined),
            )
          }
        >
          Build proof cards
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending || !passportId}
          onClick={() =>
            run("Assessment report", () =>
              generateAssessmentReportAction(athleteId, passportId ?? undefined),
            )
          }
        >
          Generate assessment report
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending || !passportId}
          onClick={() =>
            run("Review submission", () =>
              submitPassportForReviewAction(passportId!),
            )
          }
        >
          Submit for review
        </GlowButton>
      </div>
      {pending ? (
        <p className="mt-3 text-sm text-electric" role="status">
          Working…
        </p>
      ) : null}
      {notice ? (
        <p className="mt-3 text-sm text-white/80" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 text-sm text-rose-300" role="alert">
          {error}
        </p>
      ) : null}
    </GlassPanel>
  );
}
