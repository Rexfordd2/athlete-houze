import { GlassPanel } from "@/components/ui/GlassPanel";
import type { ReadinessBreakdown } from "@/lib/passport/types";

interface PassportReadinessScoreProps {
  readiness: ReadinessBreakdown | null;
  /**
   * Null before anything has been scored. A zero would read as "you scored
   * zero" rather than "nothing has been measured yet", which is the honest
   * state for an athlete who has not created a draft.
   */
  readinessScore: number | null;
}

export function PassportReadinessScore({
  readiness,
  readinessScore,
}: PassportReadinessScoreProps) {
  return (
    <GlassPanel accentColor="#00b4ff">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
        Readiness Score
      </p>
      {readinessScore === null ? (
        <p className="mt-2 text-sm text-white/85">
          Not scored yet. Creating a draft is what measures it.
        </p>
      ) : (
        <p className="mt-2 font-display text-5xl text-white">{readinessScore}</p>
      )}
      <p className="mt-1 text-xs text-muted">
        Measures profile completeness and proof — not a promise of recruiting or NIL success.
      </p>
      {readiness ? (
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <ScoreItem label="Profile" value={readiness.profileCompleteness} />
          <ScoreItem label="Performance" value={readiness.performanceProof} />
          <ScoreItem label="Content" value={readiness.contentProof} />
          <ScoreItem label="Recruiting" value={readiness.recruitingReadiness} />
          <ScoreItem label="Sponsor" value={readiness.sponsorReadiness} />
          <ScoreItem label="Review" value={readiness.reviewReadiness} />
        </div>
      ) : null}
      {readiness && readiness.missingItems.length > 0 ? (
        <div className="mt-4">
          <p className="font-hud text-xs uppercase text-muted">Missing Data</p>
          <ul className="mt-2 space-y-1 text-sm text-white/80">
            {readiness.missingItems.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </GlassPanel>
  );
}

function ScoreItem({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-sm border border-white/10 p-2">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-hud text-lg text-white">{value}</p>
    </div>
  );
}
