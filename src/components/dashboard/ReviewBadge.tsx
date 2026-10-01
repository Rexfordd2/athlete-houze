import { cn } from "@/lib/cn";
import type { ApprovalStatus } from "@/lib/athlete-graph/types";

const statusStyles: Record<ApprovalStatus, string> = {
  draft: "border-white/20 bg-white/5 text-muted",
  needs_review: "border-electric/40 bg-electric/10 text-electric",
  approved: "border-emerald/40 bg-emerald/10 text-emerald",
  rejected: "border-red-400/40 bg-red-400/10 text-red-300",
};

const statusLabels: Record<ApprovalStatus, string> = {
  draft: "Suggested",
  needs_review: "Needs review",
  approved: "Reviewed",
  rejected: "Needs information",
};

interface ReviewBadgeProps {
  approvalStatus: ApprovalStatus | string;
  humanReviewRequired?: boolean;
  className?: string;
}

export function ReviewBadge({
  approvalStatus,
  humanReviewRequired,
  className,
}: ReviewBadgeProps) {
  const status = (approvalStatus in statusStyles
    ? approvalStatus
    : humanReviewRequired
      ? "needs_review"
      : "draft") as ApprovalStatus;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm border px-2 py-0.5 font-hud text-[10px] uppercase tracking-wider",
        statusStyles[status],
        className,
      )}
    >
      {statusLabels[status]}
    </span>
  );
}
