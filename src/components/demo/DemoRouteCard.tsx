import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { DemoRouteStep } from "@/lib/demo";

interface DemoRouteCardProps {
  step: DemoRouteStep;
  sharePath?: string | null;
  audience?: keyof DemoRouteStep["audiencePitch"];
}

export function DemoRouteCard({
  step,
  sharePath,
  audience = "general",
}: DemoRouteCardProps) {
  const href =
    step.stepKey === "public-share" && sharePath
      ? sharePath
      : step.routePath.includes("[token]")
        ? null
        : step.routePath;

  const pitch = step.audiencePitch[audience] ?? step.audiencePitch.general;

  return (
    <GlassPanel className="transition hover:border-gold/30">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
            {step.stepOrder}. {step.stepKey}
          </p>
          <p className="mt-1 font-display text-lg text-white">{step.title}</p>
          <p className="mt-2 text-sm text-muted">{pitch}</p>
        </div>
        {href ? (
          <Link
            href={href}
            className="shrink-0 font-hud text-sm text-electric hover:text-white"
            target="_blank"
          >
            Open →
          </Link>
        ) : (
          <span className="shrink-0 font-hud text-xs text-muted">No link</span>
        )}
      </div>
    </GlassPanel>
  );
}
