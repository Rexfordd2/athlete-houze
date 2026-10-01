import { GlassPanel } from "@/components/ui/GlassPanel";
import { ReviewBadge } from "@/components/dashboard/ReviewBadge";

interface WeeklyReportPreviewProps {
  summary?: string | null;
  generatedAt?: string;
  approvalStatus?: string;
  humanReviewRequired?: boolean;
}

export function WeeklyReportPreview({
  summary,
  generatedAt,
  approvalStatus,
  humanReviewRequired,
}: WeeklyReportPreviewProps) {
  return (
    <GlassPanel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Parent Weekly Report
        </p>
        {approvalStatus ? (
          <ReviewBadge
            approvalStatus={approvalStatus}
            humanReviewRequired={humanReviewRequired}
          />
        ) : null}
      </div>
      {summary ? (
        <>
          <p className="mt-3 text-sm leading-relaxed text-white/90">{summary}</p>
          {generatedAt ? (
            <p className="mt-2 text-xs text-muted">
              Last generated {new Date(generatedAt).toLocaleString()}
            </p>
          ) : null}
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">
          No weekly report yet. Generate one for a parent-facing summary.
        </p>
      )}
    </GlassPanel>
  );
}
