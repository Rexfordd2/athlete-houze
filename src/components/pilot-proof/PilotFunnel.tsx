import { GlassPanel } from "@/components/ui/GlassPanel";
import type { ConversionFunnel } from "@/lib/pilot-proof/types";

const FUNNEL_STEPS: Array<{
  key: keyof ConversionFunnel;
  label: string;
}> = [
  { key: "interested", label: "Interested" },
  { key: "registered", label: "Registered" },
  { key: "attended", label: "Attended" },
  { key: "assessmentCompleted", label: "Assessment Done" },
  { key: "passportPublished", label: "Passport Published" },
  { key: "shareLinkCreated", label: "Share Link" },
  { key: "sponsorReady", label: "Sponsor Ready" },
  { key: "packageActiveOrCompleted", label: "Package Active" },
];

interface PilotFunnelProps {
  funnel: ConversionFunnel;
}

export function PilotFunnel({ funnel }: PilotFunnelProps) {
  const max = Math.max(...FUNNEL_STEPS.map((s) => funnel[s.key]), 1);

  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Proof Conversion Funnel
      </p>
      <p className="mt-1 text-sm text-muted">
        Assessment Event → Passport → Share → Sponsor readiness
      </p>
      <div className="mt-4 space-y-3">
        {FUNNEL_STEPS.map((step) => {
          const count = funnel[step.key];
          const width = Math.max((count / max) * 100, count > 0 ? 8 : 0);
          return (
            <div key={step.key}>
              <div className="flex justify-between text-sm">
                <span className="text-muted">{step.label}</span>
                <span className="font-hud text-white">{count}</span>
              </div>
              <div className="mt-1 h-2 rounded-sm bg-white/5">
                <div
                  className="h-full rounded-sm bg-gold/70 transition-all"
                  style={{ width: `${width}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </GlassPanel>
  );
}
