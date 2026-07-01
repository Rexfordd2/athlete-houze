import { cn } from "@/lib/cn";
import type { MomentumScores } from "@/lib/athlete-graph/types";

const LABELS: Record<keyof MomentumScores, string> = {
  performance: "Performance",
  content: "Content",
  audience: "Audience",
  recruiting: "Recruiting",
  opportunity: "Opportunity",
};

interface ScoreMovementProps {
  deltas: Partial<Record<keyof MomentumScores, number>>;
  className?: string;
}

export function ScoreMovement({ deltas, className }: ScoreMovementProps) {
  const entries = (Object.keys(LABELS) as Array<keyof MomentumScores>).filter(
    (key) => deltas[key] !== undefined && deltas[key] !== 0,
  );

  if (entries.length === 0) return null;

  return (
    <div
      className={cn(
        "glass-hud rounded-sm border border-emerald/30 px-4 py-3",
        className,
      )}
    >
      <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-emerald">
        Score Movement
      </p>
      <div className="mt-2 flex flex-wrap gap-3">
        {entries.map((key) => {
          const delta = deltas[key] ?? 0;
          const sign = delta > 0 ? "+" : "";
          return (
            <span
              key={key}
              className={cn(
                "font-hud text-xs uppercase tracking-wider",
                delta > 0 ? "text-emerald" : delta < 0 ? "text-red-300" : "text-muted",
              )}
            >
              {LABELS[key]} {sign}
              {delta}
            </span>
          );
        })}
      </div>
    </div>
  );
}
