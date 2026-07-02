import { GlassPanel } from "@/components/ui/GlassPanel";
import { ReviewBadge } from "@/components/dashboard/ReviewBadge";
import type { WeeklyAutopilotReviewRow } from "@/lib/orchestration/types";

interface WeeklyAutopilotReviewProps {
  review: WeeklyAutopilotReviewRow | null;
}

export function WeeklyAutopilotReview({ review }: WeeklyAutopilotReviewProps) {
  const wins = (review?.wins as string[] | undefined) ?? [];
  const risks = (review?.risks as string[] | undefined) ?? [];
  const priorities = (review?.nextWeekPriorities as string[] | undefined) ?? [];

  return (
    <GlassPanel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Weekly Autopilot Review
        </p>
        {review?.approvalStatus ? (
          <ReviewBadge
            approvalStatus={review.approvalStatus}
            humanReviewRequired={review.humanReviewRequired}
          />
        ) : null}
      </div>

      {review ? (
        <div className="mt-3 space-y-4 text-sm">
          <div>
            <h3 className="font-display text-lg text-white">{review.headline}</h3>
            <p className="mt-2 leading-relaxed text-white/90">{review.summary}</p>
          </div>

          {wins.length > 0 ? (
            <div>
              <p className="font-hud text-xs uppercase tracking-wider text-emerald-400">Wins</p>
              <ul className="mt-1 list-inside list-disc text-white/85">
                {wins.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {risks.length > 0 ? (
            <div>
              <p className="font-hud text-xs uppercase tracking-wider text-amber-400">Risks</p>
              <ul className="mt-1 list-inside list-disc text-white/85">
                {risks.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {priorities.length > 0 ? (
            <div>
              <p className="font-hud text-xs uppercase tracking-wider text-muted">
                Next week priorities
              </p>
              <ol className="mt-1 list-inside list-decimal text-white/85">
                {priorities.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ol>
            </div>
          ) : null}

          <div>
            <p className="font-hud text-xs uppercase tracking-wider text-muted">Parent summary</p>
            <p className="mt-1 text-white/85">{review.parentSummary}</p>
          </div>

          <div>
            <p className="font-hud text-xs uppercase tracking-wider text-muted">Operator notes</p>
            <p className="mt-1 text-white/85">{review.operatorNotes}</p>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">
          No weekly autopilot review yet. Run AI Growth Staff with weekly orchestration to generate one.
        </p>
      )}
    </GlassPanel>
  );
}
