import type { DeploymentReadiness } from "@/lib/deployment";
import { GlassPanel } from "@/components/ui/GlassPanel";

interface DeploymentSafetyPanelProps {
  readiness: DeploymentReadiness;
}

export function DeploymentSafetyPanel({ readiness }: DeploymentSafetyPanelProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Safety & Blockers
      </p>

      {readiness.blockers.length > 0 ? (
        <div className="mt-4 rounded-sm border border-red-400/30 bg-red-400/10 p-3">
          <p className="font-hud text-xs uppercase text-red-300">Blockers</p>
          <ul className="mt-2 list-inside list-disc text-sm text-red-100">
            {readiness.blockers.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-4 text-sm text-emerald">No deployment blockers detected.</p>
      )}

      {readiness.warnings.length > 0 ? (
        <div className="mt-4 rounded-sm border border-amber-500/30 bg-amber-500/10 p-3">
          <p className="font-hud text-xs uppercase text-amber-300">Warnings</p>
          <ul className="mt-2 list-inside list-disc text-sm text-amber-100">
            {readiness.warnings.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {readiness.nextActions.length > 0 ? (
        <div className="mt-4">
          <p className="font-hud text-xs uppercase text-muted">Next actions</p>
          <ul className="mt-2 list-inside list-disc text-sm text-white/85">
            {readiness.nextActions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="mt-4 text-xs text-muted">
        This page is read-only. No secrets, DB URLs, API keys, or contact PII are
        exposed here.
      </p>
    </GlassPanel>
  );
}
