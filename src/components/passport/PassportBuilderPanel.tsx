"use client";

import { useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { DemoMutationNotice } from "@/components/deployment/DemoMutationNotice";
import {
  generatePassportDraftAction,
  generateProofCardsAction,
  generateAssessmentReportAction,
  submitPassportForReviewAction,
  approvePassportAction,
  rejectPassportAction,
  publishPassportAction,
  createPassportShareLinkAction,
} from "@/app/actions/passport-actions";

interface PassportBuilderPanelProps {
  athleteId: string;
  passportId: string | null;
  status: string | null;
  mutationsEnabled?: boolean;
}

export function PassportBuilderPanel({
  athleteId,
  passportId,
  status,
  mutationsEnabled = true,
}: PassportBuilderPanelProps) {
  const [pending, startTransition] = useTransition();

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
        Passport Builder
      </p>
      <p className="mt-2 text-sm text-muted">
        Status: {status ?? "not created"} — all generation requires explicit action.
      </p>
      <DemoMutationNotice mutationsEnabled={mutationsEnabled} />
      <div className="mt-4 flex flex-wrap gap-2">
        <GlowButton
          disabled={pending || !mutationsEnabled}
          onClick={() => runAction(() => generatePassportDraftAction(athleteId))}
        >
          Generate Passport Draft
        </GlowButton>
        <GlowButton
          disabled={pending || !mutationsEnabled || !passportId}
          onClick={() => runAction(() => generateProofCardsAction(athleteId, passportId!))}
        >
          Generate Proof Cards
        </GlowButton>
        <GlowButton
          disabled={pending || !mutationsEnabled || !passportId}
          onClick={() =>
            runAction(() => generateAssessmentReportAction(athleteId, passportId!))
          }
        >
          Generate Assessment Report
        </GlowButton>
        <GlowButton
          disabled={pending || !mutationsEnabled || !passportId}
          onClick={() => runAction(() => submitPassportForReviewAction(passportId!))}
        >
          Submit for Review
        </GlowButton>
        <GlowButton
          disabled={pending || !mutationsEnabled || !passportId}
          onClick={() => runAction(() => approvePassportAction(passportId!))}
        >
          Approve Passport
        </GlowButton>
        <GlowButton
          disabled={pending || !mutationsEnabled || !passportId}
          onClick={() =>
            runAction(() => rejectPassportAction(passportId!, "Needs revision"))
          }
        >
          Reject Passport
        </GlowButton>
        <GlowButton
          disabled={pending || !mutationsEnabled || !passportId}
          onClick={() => runAction(() => publishPassportAction(passportId!))}
        >
          Publish Passport
        </GlowButton>
        <GlowButton
          disabled={pending || !mutationsEnabled || !passportId}
          onClick={() => runAction(() => createPassportShareLinkAction(passportId!))}
        >
          Create Demo Share Link
        </GlowButton>
      </div>
    </GlassPanel>
  );
}
