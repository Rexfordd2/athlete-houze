"use client";

import { useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { DemoMutationNotice } from "@/components/deployment/DemoMutationNotice";
import {
  computePilotProofMetricsAction,
  createFoundingAthletePackageAction,
  generateSponsorReadinessRecordAction,
  seedDemoPilotProofAction,
} from "@/app/actions/pilot-proof-actions";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

interface PilotProofActionsProps {
  cohortId: string | null;
  mutationsEnabled?: boolean;
}

export function PilotProofActions({
  cohortId,
  mutationsEnabled = true,
}: PilotProofActionsProps) {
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
        Pilot Proof Actions
      </p>
      <p className="mt-2 text-sm text-muted">
        Explicit actions only — page render is read-only.
      </p>
      <DemoMutationNotice mutationsEnabled={mutationsEnabled} />
      <div className="mt-4 flex flex-wrap gap-2">
        <GlowButton
          disabled={pending || !mutationsEnabled}
          onClick={() => runAction(() => seedDemoPilotProofAction())}
        >
          Seed Demo Pilot Proof
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending || !mutationsEnabled || !cohortId}
          onClick={() =>
            runAction(() => computePilotProofMetricsAction(cohortId ?? undefined))
          }
        >
          Compute Pilot Metrics
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending || !mutationsEnabled}
          onClick={() =>
            runAction(() => generateSponsorReadinessRecordAction(DEMO_ATHLETE_ID))
          }
        >
          Generate Sponsor Readiness
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending || !mutationsEnabled}
          onClick={() => runAction(() => createFoundingAthletePackageAction())}
        >
          Create Founding Athlete Package
        </GlowButton>
      </div>
    </GlassPanel>
  );
}
