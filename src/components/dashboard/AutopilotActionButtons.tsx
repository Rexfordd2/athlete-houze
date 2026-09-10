"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  approveAction,
  completeAction,
  rejectAction,
  submitActionForReview,
} from "@/app/actions/autopilot-actions";
import { DemoMutationNotice } from "@/components/deployment/DemoMutationNotice";
import { cn } from "@/lib/cn";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";
import type { MomentumScores } from "@/lib/athlete-graph/types";

interface AutopilotActionButtonsProps {
  action: AutopilotActionRow;
  onScoreMovement?: (deltas: Record<keyof MomentumScores, number>) => void;
  mutationsEnabled?: boolean;
  /**
   * Whether the signed-in caller holds review authority for this athlete.
   * An athlete cannot approve their own work, so their view has no
   * approve/reject controls to click.
   */
  canReview?: boolean;
}

export function AutopilotActionButtons({
  action,
  onScoreMovement,
  mutationsEnabled = true,
  canReview = false,
}: AutopilotActionButtonsProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleComplete() {
    setLoading(true);
    setError(null);
    // No evidence URL is invented here; evidence is attached where it exists.
    const result = await completeAction(action.id, {
      notes: `Completed via dashboard — ${action.category}`,
    });
    setLoading(false);
    if (!result.success) {
      setError(result.error ?? "Failed");
      return;
    }
    if ("scoreDeltas" in result && result.scoreDeltas) {
      onScoreMovement?.(result.scoreDeltas);
    }
    router.refresh();
  }

  async function handleSubmit() {
    setLoading(true);
    setError(null);
    const result = await submitActionForReview(action.id, {
      notes: "Submitted for parent/operator review",
    });
    setLoading(false);
    if (!result.success) {
      setError(result.error ?? "Failed");
      return;
    }
    router.refresh();
  }

  async function handleApprove() {
    setLoading(true);
    setError(null);
    const result = await approveAction(action.id);
    setLoading(false);
    if (!result.success) {
      setError(result.error ?? "Approval failed");
      return;
    }
    router.refresh();
  }

  async function handleReject() {
    setLoading(true);
    setError(null);
    const result = await rejectAction(action.id, "Needs revision before approval");
    setLoading(false);
    if (!result.success) {
      setError(result.error ?? "Rejection failed");
      return;
    }
    router.refresh();
  }

  const btnClass =
    "inline-flex min-h-11 items-center rounded-sm border px-4 font-hud text-[11px] uppercase tracking-wider transition focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50";

  if (!mutationsEnabled) {
    return <DemoMutationNotice mutationsEnabled={false} />;
  }

  return (
    <div
      className="mt-4 flex flex-wrap gap-2"
      data-autopilot-action-id={action.id}
      data-autopilot-action-status={action.status}
    >
      {action.status === "todo" || action.status === "in_progress" ? (
        <>
          {action.humanReviewRequired && action.approvalStatus !== "approved" ? (
            <button
              type="button"
              disabled={loading}
              onClick={handleSubmit}
              className={cn(btnClass, "border-electric/40 bg-electric/10 text-electric")}
            >
              Submit for review
            </button>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={handleComplete}
              className={cn(btnClass, "border-emerald/40 bg-emerald/10 text-emerald")}
            >
              Complete
            </button>
          )}
        </>
      ) : null}

      {canReview &&
      (action.approvalStatus === "needs_review" || action.status === "submitted") ? (
        <>
          <button
            type="button"
            disabled={loading}
            onClick={handleApprove}
            className={cn(btnClass, "border-emerald/40 bg-emerald/10 text-emerald")}
          >
            Approve
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleReject}
            className={cn(btnClass, "border-red-400/40 bg-red-400/10 text-red-300")}
          >
            Reject
          </button>
        </>
      ) : null}

      {error ? <p className="w-full text-xs text-red-300">{error}</p> : null}
    </div>
  );
}
