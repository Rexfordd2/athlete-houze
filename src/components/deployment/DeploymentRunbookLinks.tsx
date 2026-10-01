import { GlassPanel } from "@/components/ui/GlassPanel";

const RUNBOOKS = [
  {
    title: "Founder Demo Runbook",
    path: "docs/DEMO_RUNBOOK.md",
    description: "Route order, talk tracks, and feedback capture.",
  },
  {
    title: "Deployment Checklist",
    path: "docs/DEPLOYMENT_CHECKLIST.md",
    description: "Env vars, migrations, smoke checks, and go/no-go gates.",
  },
  {
    title: "Environment Guide",
    path: "docs/ENVIRONMENT.md",
    description: "APP_ENV modes, demo flags, and secret handling.",
  },
  {
    title: "Rollback Plan",
    path: "docs/ROLLBACK_PLAN.md",
    description: "Revert deploys and disable demo mutations safely.",
  },
  {
    title: "Safety and Trust Rules",
    path: "docs/SAFETY_AND_TRUST_RULES.md",
    description: "Banned claims and safe language guardrails.",
  },
] as const;

export function DeploymentRunbookLinks() {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Docs & Runbooks
      </p>
      <ul className="mt-4 space-y-3">
        {RUNBOOKS.map((doc) => (
          <li
            key={doc.path}
            className="rounded-sm border border-white/10 p-3"
          >
            <p className="font-display text-base text-white">{doc.title}</p>
            <p className="mt-1 font-mono text-xs text-electric">{doc.path}</p>
            <p className="mt-1 text-xs text-muted">{doc.description}</p>
          </li>
        ))}
      </ul>
    </GlassPanel>
  );
}
