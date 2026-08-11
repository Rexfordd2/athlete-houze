import type { ModulePhase } from "@/lib/athlete-houze/types";

const LABELS: Record<ModulePhase, string> = {
  mvp: "MVP",
  "near-term": "Near-term",
  "future-state": "Future-state",
};

const STYLES: Record<ModulePhase, string> = {
  mvp: "border-gold/40 bg-gold/10 text-gold",
  "near-term": "border-electric/40 bg-electric/10 text-electric",
  "future-state": "border-white/20 bg-white/5 text-muted",
};

interface StatusBadgeProps {
  phase: ModulePhase;
}

export function StatusBadge({ phase }: StatusBadgeProps) {
  return (
    <span
      className={`inline-block rounded-sm border px-2 py-0.5 font-hud text-[10px] uppercase tracking-wider ${STYLES[phase]}`}
    >
      {LABELS[phase]}
    </span>
  );
}
