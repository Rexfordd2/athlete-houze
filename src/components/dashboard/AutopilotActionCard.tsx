import { GlassPanel } from "@/components/ui/GlassPanel";
import { ReviewBadge } from "@/components/dashboard/ReviewBadge";
import { AutopilotActionButtons } from "@/components/dashboard/AutopilotActionButtons";
import { HydratedTimestamp } from "@/components/ui/HydratedTimestamp";
import { cn } from "@/lib/cn";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";

const priorityStyles: Record<string, string> = {
  low: "text-muted",
  medium: "text-white/80",
  high: "text-gold",
  urgent: "text-red-300",
};

interface AutopilotActionCardProps {
  action: AutopilotActionRow;
  onScoreMovement?: (deltas: Record<keyof import("@/lib/athlete-graph/types").MomentumScores, number>) => void;
  mutationsEnabled?: boolean;
  canReview?: boolean;
}

export function AutopilotActionCard({
  action,
  onScoreMovement,
  mutationsEnabled = true,
  canReview = false,
}: AutopilotActionCardProps) {
  return (
    <GlassPanel
      data-autopilot-action-id={action.id}
      data-autopilot-action-key={action.actionKey}
      data-autopilot-action-status={action.status}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-hud text-xs uppercase tracking-[0.15em] text-gold">
          {action.category}
        </p>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "font-hud text-[10px] uppercase tracking-wider",
              priorityStyles[action.priority] ?? priorityStyles.medium,
            )}
          >
            {action.priority}
          </span>
          <ReviewBadge
            approvalStatus={action.approvalStatus}
            humanReviewRequired={action.humanReviewRequired}
          />
        </div>
      </div>

      <h4 className="mt-2 font-display text-lg text-white">{action.title}</h4>
      <p className="mt-2 text-xs text-muted">{action.whyItMatters}</p>
      <p className="mt-3 text-sm leading-relaxed text-white/85">{action.instructions}</p>

      <div className="mt-3 flex flex-wrap gap-3 text-[10px] font-hud uppercase tracking-wider text-muted">
        <span>Status: {action.status.replace("_", " ")}</span>
        {action.dueDate ? (
          <span>
            Due:{" "}
            <HydratedTimestamp
              instant={
                action.dueDate instanceof Date
                  ? action.dueDate.toISOString()
                  : String(action.dueDate)
              }
              style="date"
            />
          </span>
        ) : null}
      </div>

      <AutopilotActionButtons
        action={action}
        onScoreMovement={onScoreMovement}
        mutationsEnabled={mutationsEnabled}
        canReview={canReview}
      />
    </GlassPanel>
  );
}
