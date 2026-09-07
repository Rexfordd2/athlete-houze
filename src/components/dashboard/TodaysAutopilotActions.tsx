"use client";

import { useState } from "react";
import { AutopilotActionCard } from "@/components/dashboard/AutopilotActionCard";
import { ScoreMovement } from "@/components/dashboard/ScoreMovement";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";
import type { MomentumScores } from "@/lib/athlete-graph/types";

const GROUP_ORDER = [
  { key: "training", label: "Training" },
  { key: "content", label: "Content" },
  { key: "recruiting", label: "Recruiting" },
  { key: "opportunity", label: "Opportunity" },
  { key: "recovery", label: "Recovery" },
  { key: "parent", label: "Parent" },
] as const;

interface TodaysAutopilotActionsProps {
  actions: AutopilotActionRow[];
  recentlyCompleted?: AutopilotActionRow[];
  mutationsEnabled?: boolean;
  canReview?: boolean;
}

export function TodaysAutopilotActions({
  actions,
  recentlyCompleted = [],
  mutationsEnabled = true,
  canReview = false,
}: TodaysAutopilotActionsProps) {
  const [scoreDeltas, setScoreDeltas] = useState<Partial<
    Record<keyof MomentumScores, number>
  > | null>(null);

  if (actions.length === 0 && recentlyCompleted.length === 0) {
    return (
      <section className="glass-hud rounded-sm p-6">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-muted">
          Today&apos;s Autopilot Actions
        </p>
        <p className="mt-4 text-sm text-muted">
          No actions yet — generate today&apos;s autopilot plan to create trackable tasks.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-muted">
            Today&apos;s Autopilot Actions
          </p>
          <h3 className="font-display text-xl text-white">Train · Capture · Recruit · Unlock</h3>
        </div>
        {scoreDeltas ? <ScoreMovement deltas={scoreDeltas} /> : null}
      </div>

      {GROUP_ORDER.map(({ key, label }) => {
        const group = actions.filter((a) => a.category === key);
        if (group.length === 0) return null;
        return (
          <div key={key}>
            <p className="mb-3 font-hud text-[10px] uppercase tracking-[0.2em] text-gold">
              {label}
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              {group.map((action) => (
                <AutopilotActionCard
                  key={action.id}
                  action={action}
                  onScoreMovement={(deltas) => setScoreDeltas(deltas)}
                  mutationsEnabled={mutationsEnabled}
                  canReview={canReview}
                />
              ))}
            </div>
          </div>
        );
      })}

      {recentlyCompleted.length > 0 ? (
        <div>
          <p className="mb-3 font-hud text-[10px] uppercase tracking-[0.2em] text-muted">
            Recently finished
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            {recentlyCompleted.map((action) => (
              <AutopilotActionCard
                key={action.id}
                action={action}
                canReview={false}
              />
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
