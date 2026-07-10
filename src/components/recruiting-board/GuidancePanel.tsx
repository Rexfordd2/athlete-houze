import { GlassPanel } from "@/components/ui/GlassPanel";

interface GuidancePanelProps {
  children: string;
}

export function GuidancePanel({ children }: GuidancePanelProps) {
  return (
    <GlassPanel className="border border-sky-500/20 bg-sky-500/5 p-4">
      <p className="font-hud text-xs uppercase tracking-wider text-sky-200">What to do next</p>
      <p className="mt-2 text-sm leading-relaxed text-white/90">{children}</p>
    </GlassPanel>
  );
}
