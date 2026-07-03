"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  approveAction,
  approveAgentRun,
  approveAutopilotPlan,
  rejectAction,
  rejectAgentRun,
  rejectAutopilotPlan,
} from "@/app/actions/autopilot-actions";
import { ReviewBadge } from "@/components/dashboard/ReviewBadge";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { cn } from "@/lib/cn";
import type { ReviewQueueItem } from "@/lib/reviews/types";

const typeLabels: Record<ReviewQueueItem["type"], string> = {
  autopilot_action: "Action",
  agent_run: "Agent Run",
  autopilot_plan: "Plan",
  campaign_deliverable: "Deliverable",
  athlete_passport: "Passport",
};

interface ParentReviewQueueProps {
  items: ReviewQueueItem[];
}

export function ParentReviewQueue({ items }: ParentReviewQueueProps) {
  const router = useRouter();
  const [loadingId, setLoadingId] = useState<string | null>(null);

  async function handleApprove(item: ReviewQueueItem) {
    setLoadingId(item.id);
    if (item.type === "autopilot_action") await approveAction(item.id);
    else if (item.type === "agent_run") await approveAgentRun(item.id);
    else if (item.type === "autopilot_plan") await approveAutopilotPlan(item.id);
    setLoadingId(null);
    router.refresh();
  }

  async function handleReject(item: ReviewQueueItem) {
    setLoadingId(item.id);
    if (item.type === "autopilot_action") await rejectAction(item.id, "Rejected by parent/operator");
    else if (item.type === "agent_run") await rejectAgentRun(item.id, "Rejected by parent/operator");
    else if (item.type === "autopilot_plan") {
      await rejectAutopilotPlan(item.id, "Rejected by parent/operator");
    }
    setLoadingId(null);
    router.refresh();
  }

  const btnClass =
    "rounded-sm border px-2 py-1 font-hud text-[10px] uppercase tracking-wider disabled:opacity-50";

  return (
    <section className="space-y-4">
      <div>
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-muted">
          Parent / Operator Review Queue
        </p>
        <h3 className="font-display text-xl text-white">Keep the athlete safe and supported</h3>
      </div>

      {items.length === 0 ? (
        <GlassPanel>
          <p className="text-sm text-muted">No items pending review.</p>
        </GlassPanel>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <GlassPanel key={`${item.type}-${item.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-hud text-[10px] uppercase tracking-wider text-gold">
                      {typeLabels[item.type]}
                    </span>
                    {item.category ? (
                      <span className="text-[10px] text-muted">· {item.category}</span>
                    ) : null}
                    <ReviewBadge
                      approvalStatus={item.approvalStatus}
                      humanReviewRequired={item.humanReviewRequired}
                    />
                  </div>
                  <p className="mt-2 text-sm text-white">{item.title}</p>
                  <p className="mt-1 text-xs text-muted">{item.summary}</p>
                </div>
                {item.type !== "campaign_deliverable" ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={loadingId === item.id}
                      onClick={() => handleApprove(item)}
                      className={cn(btnClass, "border-emerald/40 text-emerald")}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={loadingId === item.id}
                      onClick={() => handleReject(item)}
                      className={cn(btnClass, "border-red-400/40 text-red-300")}
                    >
                      Reject
                    </button>
                  </div>
                ) : null}
              </div>
            </GlassPanel>
          ))}
        </div>
      )}
    </section>
  );
}
