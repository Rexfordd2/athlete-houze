import { GlassPanel } from "@/components/ui/GlassPanel";
import type { DemoScriptSection } from "@/lib/demo";

interface DemoScriptPanelProps {
  script: DemoScriptSection;
}

export function DemoScriptPanel({ script }: DemoScriptPanelProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Founder Talk Track
      </p>
      <h3 className="mt-2 font-display text-xl text-white">{script.headline}</h3>
      <p className="mt-3 text-sm text-white/90">{script.opening}</p>
      <ul className="mt-4 space-y-2">
        {script.keyPoints.map((point) => (
          <li key={point} className="flex gap-2 text-sm text-muted">
            <span className="text-gold">→</span>
            <span>{point}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t border-white/10 pt-4 text-sm text-white/80">
        {script.closing}
      </p>
    </GlassPanel>
  );
}
