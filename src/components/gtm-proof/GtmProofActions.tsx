"use client";

import { useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  computeGtmProofMetricsAction,
  generateOutreachDraftsAction,
  seedDemoGtmProofAction,
} from "@/app/actions/gtm-proof-actions";

export function GtmProofActions() {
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
        GTM Proof Actions
      </p>
      <p className="mt-2 text-sm text-muted">
        Explicit actions only — page render is read-only.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <GlowButton
          disabled={pending}
          onClick={() => runAction(() => seedDemoGtmProofAction())}
        >
          Seed Demo GTM Proof
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending}
          onClick={() => runAction(() => computeGtmProofMetricsAction({}))}
        >
          Compute GTM Metrics
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending}
          onClick={() => runAction(() => generateOutreachDraftsAction({ targetType: "all" }))}
        >
          Generate Outreach Drafts
        </GlowButton>
      </div>
    </GlassPanel>
  );
}
