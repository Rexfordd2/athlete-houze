"use client";

import type { DeploymentReadiness } from "@/lib/deployment";

interface DeploymentEnvSummaryProps {
  readiness: DeploymentReadiness;
  runtime: {
    appEnv: string;
    nodeEnv: string;
    siteUrlLabel: string | null;
    vercelUrlLabel: string | null;
  };
}

export function DeploymentEnvSummary({
  readiness,
  runtime,
}: DeploymentEnvSummaryProps) {
  const rows = [
    { label: "Environment mode", value: readiness.environmentMode },
    { label: "Node environment", value: runtime.nodeEnv },
    { label: "Demo mode", value: readiness.demoMode ? "enabled" : "disabled" },
    {
      label: "Demo mutations",
      value: readiness.demoMutationsEnabled ? "enabled" : "disabled",
    },
    {
      label: "Demo reset",
      value: readiness.demoResetEnabled ? "enabled" : "disabled",
    },
    {
      label: "Database",
      value: readiness.dbConfigured ? "configured" : "missing",
    },
    {
      label: "Public URL",
      value: readiness.siteUrlConfigured
        ? runtime.siteUrlLabel ?? runtime.vercelUrlLabel ?? "configured"
        : "not configured",
    },
    {
      label: "External QA",
      value: readiness.externalQaConfigured ? "SITE_URL configured" : "SITE_URL missing",
    },
    {
      label: "Safe demo mode",
      value: readiness.safeDemoMode ? "readonly (mutations off)" : "not readonly-safe",
    },
    {
      label: "Public health endpoint",
      value: readiness.safePublicHealthEnabled ? "enabled" : "restricted",
    },
  ];

  return (
    <div className="glass-hud rounded-sm p-6">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Safe Config Summary
      </p>
      <dl className="mt-4 space-y-3">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between border-b border-white/10 pb-2"
          >
            <dt className="text-sm text-muted">{row.label}</dt>
            <dd className="font-hud text-sm text-white">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
