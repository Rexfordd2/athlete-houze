import { GlassPanel } from "@/components/ui/GlassPanel";
import type { AlumniImpactUnlock } from "@/lib/autopilot/action-schemas";

const statusLabels: Record<AlumniImpactUnlock["status"], string> = {
  locked: "Locked",
  in_progress: "In Progress",
  eligible: "Eligible",
  unlocked: "Unlocked",
};

interface AlumniImpactUnlockProps {
  unlock?: AlumniImpactUnlock;
  fundName?: string;
}

export function AlumniImpactUnlockPanel({ unlock, fundName }: AlumniImpactUnlockProps) {
  if (!unlock) return null;

  return (
    <GlassPanel accentColor="#4ade80">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-emerald">
        Alumni Impact Unlock
      </p>
      {fundName ? (
        <p className="mt-1 text-xs text-muted">{fundName}</p>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
            Current growth credits
          </p>
          <p className="mt-1 font-display text-2xl text-white">{unlock.currentCredits}</p>
        </div>
        <div>
          <p className="font-hud text-[10px] uppercase tracking-wider text-muted">Status</p>
          <p className="mt-1 text-sm text-emerald">{statusLabels[unlock.status]}</p>
        </div>
      </div>

      <p className="mt-4 text-sm text-white/90">{unlock.unlockCondition}</p>

      <div className="mt-4">
        <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
          Potential uses
        </p>
        <ul className="mt-2 space-y-1 text-xs text-muted">
          {unlock.potentialUses.map((use) => (
            <li key={use}>· {use}</li>
          ))}
        </ul>
      </div>
    </GlassPanel>
  );
}
