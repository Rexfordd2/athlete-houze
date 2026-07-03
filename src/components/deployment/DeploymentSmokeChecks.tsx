"use client";

import type { DeploymentSmokeResult } from "@/lib/deployment";

interface DeploymentSmokeChecksProps {
  smoke: DeploymentSmokeResult | null;
}

export function DeploymentSmokeChecks({ smoke }: DeploymentSmokeChecksProps) {
  if (!smoke) {
    return (
      <div className="glass-hud rounded-sm p-6">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Smoke Checks
        </p>
        <p className="mt-3 text-sm text-muted">
          Run deployment smoke checks to validate DB, services, and privacy guards.
        </p>
      </div>
    );
  }

  return (
    <div className="glass-hud rounded-sm p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Smoke Checks
        </p>
        <p className="font-hud text-xs text-muted">
          {smoke.passed} pass · {smoke.failed} fail · {smoke.warnings} warn ·{" "}
          {smoke.skipped} skip
        </p>
      </div>
      <ul className="mt-4 space-y-2">
        {smoke.checks.map((item) => (
          <li
            key={`${item.key}-${item.label}`}
            className="flex items-start justify-between gap-3 border-b border-white/5 pb-2 text-sm"
          >
            <span className="text-white/90">{item.label}</span>
            <span
              className={
                item.status === "pass"
                  ? "text-emerald"
                  : item.status === "fail"
                    ? "text-red-300"
                    : item.status === "warn"
                      ? "text-amber-300"
                      : "text-muted"
              }
            >
              {item.status}
              {item.durationMs != null ? ` (${item.durationMs}ms)` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
