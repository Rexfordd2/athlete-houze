import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { ReviewBadge } from "@/components/dashboard/ReviewBadge";

interface AgentRun {
  id: string;
  agentId: string;
  confidenceScore: number;
  requiresHumanReview: boolean;
  humanReviewRequired?: boolean;
  approvalStatus?: string;
  reviewReason?: string | null;
  createdAt: Date;
}

interface AgentRunsListProps {
  runs: AgentRun[];
}

export function AgentRunsList({ runs }: AgentRunsListProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Recent Agent Runs
      </p>
      <ul className="mt-4 space-y-3">
        {runs.length === 0 ? (
          <li className="space-y-2 text-sm text-muted">
            <p>
              Nothing has run yet. Agents draft your weekly plan and recruiting
              messages once your profile has enough to work with.
            </p>
            <Link
              href="/dashboard/recruiting-fitmap"
              className="focus-ring inline-block rounded-sm text-gold underline"
            >
              Open Recruiting FitMap
            </Link>
          </li>
        ) : (
          runs.map((run) => (
            <li
              key={run.id}
              className="flex items-center justify-between border-b border-white/5 pb-2 text-sm"
            >
              <div>
                <p className="font-medium text-white">{run.agentId}</p>
                <p className="text-xs text-muted">
                  {new Date(run.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
                  Model confidence {Math.round(run.confidenceScore * 100)}%
                  <span className="mt-0.5 block font-sans normal-case tracking-normal">
                    Not talent, safety, or a college forecast
                  </span>
                </p>
                <ReviewBadge
                  approvalStatus={run.approvalStatus ?? "draft"}
                  humanReviewRequired={
                    run.humanReviewRequired ?? run.requiresHumanReview
                  }
                />
              </div>
            </li>
          ))
        )}
      </ul>
    </GlassPanel>
  );
}
