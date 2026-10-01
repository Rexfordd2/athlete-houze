"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { GlowButton } from "@/components/ui/GlowButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  prepareDeployableDemoAction,
  runDemoSmokeChecksAction,
  runDeploymentSmokeChecksAction,
} from "@/app/actions/deployment-actions";
import type { DeploymentReadiness } from "@/lib/deployment";

interface DeploymentActionsProps {
  readiness: DeploymentReadiness;
  onSmokeResult?: (result: Awaited<
    ReturnType<typeof runDeploymentSmokeChecksAction>
  >) => void;
}

export function DeploymentActions({
  readiness,
  onSmokeResult,
}: DeploymentActionsProps) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function runAction(
    action: () => Promise<{ success: boolean; error?: string }>,
  ) {
    startTransition(async () => {
      const result = await action();
      if (!result.success && result.error) {
        setMessage(result.error);
      } else {
        setMessage(null);
      }
    });
  }

  const mutationsDisabled = !readiness.demoMutationsEnabled;

  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Deployment Actions
      </p>
      <p className="mt-2 text-sm text-muted">
        Explicit guarded actions only — page render is read-only.
      </p>

      {mutationsDisabled ? (
        <p className="mt-3 rounded-sm border border-white/10 bg-black/20 p-3 text-sm text-muted">
          Demo actions are disabled in this environment.
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <GlowButton
          variant="ghost"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await runDeploymentSmokeChecksAction();
              onSmokeResult?.(result);
              if (!result.success && result.error) {
                setMessage(result.error);
              }
            })
          }
        >
          Run Deployment Smoke Checks
        </GlowButton>
        <GlowButton
          variant="ghost"
          disabled={pending}
          onClick={() => runAction(() => runDemoSmokeChecksAction())}
        >
          Run Demo Smoke Checks
        </GlowButton>
        <GlowButton
          disabled={pending || mutationsDisabled}
          onClick={() => runAction(() => prepareDeployableDemoAction())}
        >
          Prepare Demo Data
        </GlowButton>
        <Link href="/dashboard/demo">
          <GlowButton variant="ghost">Open Demo Dashboard</GlowButton>
        </Link>
      </div>

      {message ? <p className="mt-3 text-xs text-red-300">{message}</p> : null}
    </GlassPanel>
  );
}
