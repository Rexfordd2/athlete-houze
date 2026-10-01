import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { SafeDemoWalkthroughStep } from "@/lib/demo";

interface DemoWalkthroughProps {
  steps: SafeDemoWalkthroughStep[];
  activeStepKey?: string | null;
}

const STATUS_COLORS: Record<string, string> = {
  not_started: "text-muted",
  ready: "text-electric",
  checked: "text-emerald",
  needs_attention: "text-gold",
  skipped: "text-muted",
};

export function DemoWalkthrough({ steps, activeStepKey }: DemoWalkthroughProps) {
  if (steps.length === 0) {
    return (
      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Demo Walkthrough
        </p>
        <p className="mt-2 text-sm text-muted">
          No walkthrough steps yet. Run Prepare Demo to seed the route sequence.
        </p>
      </GlassPanel>
    );
  }

  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Start Demo — Route Sequence
      </p>
      <ol className="mt-4 space-y-3">
        {steps.map((step) => {
          const isActive = step.stepKey === activeStepKey;
          const href =
            step.routePath.includes("[token]") ? null : step.routePath;

          return (
            <li
              key={step.id}
              className={`rounded-sm border p-4 ${
                isActive
                  ? "border-gold/40 bg-gold/5"
                  : "border-white/10 bg-white/5"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-hud text-xs text-muted">
                    Step {step.stepOrder}
                  </p>
                  <p className="mt-1 font-display text-lg text-white">
                    {step.title}
                  </p>
                  {step.audiencePitch ? (
                    <p className="mt-2 text-sm text-muted">{step.audiencePitch}</p>
                  ) : null}
                  {step.operatorNotes ? (
                    <p className="mt-2 text-xs text-white/60">
                      Operator: {step.operatorNotes}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <span
                    className={`font-hud text-xs uppercase ${STATUS_COLORS[step.status] ?? "text-muted"}`}
                  >
                    {step.status.replace("_", " ")}
                  </span>
                  {href ? (
                    <Link
                      href={href}
                      className="font-hud text-sm text-electric hover:text-white"
                      target="_blank"
                    >
                      Open →
                    </Link>
                  ) : (
                    <span className="font-hud text-xs text-muted">
                      Token required
                    </span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </GlassPanel>
  );
}
