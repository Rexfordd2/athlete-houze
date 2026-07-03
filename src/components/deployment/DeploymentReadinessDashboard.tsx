"use client";

import { useState } from "react";
import Link from "next/link";
import type {
  DeploymentReadiness,
  DeploymentSmokeResult,
  SafeRuntimeConfig,
} from "@/lib/deployment";
import { DeploymentActions } from "./DeploymentActions";
import { DeploymentEnvSummary } from "./DeploymentEnvSummary";
import { DeploymentRunbookLinks } from "./DeploymentRunbookLinks";
import { DeploymentSafetyPanel } from "./DeploymentSafetyPanel";
import { DeploymentSmokeChecks } from "./DeploymentSmokeChecks";

interface DeploymentReadinessDashboardProps {
  readiness: DeploymentReadiness;
  runtime: SafeRuntimeConfig;
}

export function DeploymentReadinessDashboard({
  readiness,
  runtime,
}: DeploymentReadinessDashboardProps) {
  const [smoke, setSmoke] = useState<DeploymentSmokeResult | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Sprint 9 · Deployable Demo
          </p>
          <h2 className="mt-1 font-display text-3xl text-white">
            Deployment Readiness
          </h2>
          <p className="mt-1 text-sm text-muted">
            Safe config validation, smoke checks, and founder demo runbooks.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="font-hud text-sm uppercase tracking-wider text-muted hover:text-white"
        >
          ← Back to Momentum
        </Link>
      </div>

      <DeploymentEnvSummary
        readiness={readiness}
        runtime={{
          appEnv: runtime.appEnv,
          nodeEnv: runtime.nodeEnv,
          siteUrlLabel: runtime.siteUrlLabel,
          vercelUrlLabel: runtime.vercelUrlLabel,
        }}
      />

      <DeploymentSafetyPanel readiness={readiness} />

      <DeploymentActions
        readiness={readiness}
        onSmokeResult={(result) => {
          if (result.success && result.smoke) {
            setSmoke(result.smoke);
          }
        }}
      />

      <DeploymentSmokeChecks smoke={smoke} />

      <DeploymentRunbookLinks />
    </div>
  );
}
