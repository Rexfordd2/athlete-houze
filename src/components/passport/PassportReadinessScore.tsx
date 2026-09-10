import { GlassPanel } from "@/components/ui/GlassPanel";
import type { PublicationEligibility } from "@/lib/passport/publication-eligibility";
import type { ReadinessBreakdown } from "@/lib/passport/types";

interface PassportReadinessScoreProps {
  readiness: ReadinessBreakdown | null;
  /**
   * Current completeness used for publication. Null before anything has been
   * scored. A zero would read as "you scored zero" rather than "nothing has
   * been measured yet", which is the honest state before a draft exists.
   */
  readinessScore: number | null;
  storedReadinessScore?: number | null;
  eligibility?: PublicationEligibility | null;
}

export function PassportReadinessScore({
  readiness,
  readinessScore,
  storedReadinessScore = null,
  eligibility = null,
}: PassportReadinessScoreProps) {
  const scoreStale =
    eligibility?.scoreStale ??
    (storedReadinessScore != null &&
      readinessScore != null &&
      storedReadinessScore !== readinessScore);

  return (
    <GlassPanel accentColor="#00b4ff">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
        Completeness score
      </p>
      {readinessScore === null ? (
        <p className="mt-2 text-sm text-white/85">
          Not scored yet. Creating a draft is what measures it.
        </p>
      ) : (
        <p
          className="mt-2 font-display text-5xl text-white"
          data-readiness-score={readinessScore}
        >
          {readinessScore}
        </p>
      )}
      <p className="mt-1 text-xs text-muted">
        This number measures how complete the current Passport evidence is. It
        is not athletic worth, offer likelihood, or career potential.
      </p>
      {eligibility ? (
        <p className="mt-2 text-xs text-white/70">
          Publishing needs {eligibility.threshold}. Current score{" "}
          {eligibility.currentScore}.
          {eligibility.eligible
            ? " This Passport meets the completeness threshold."
            : " Completeness still blocks publication even if review is done."}
        </p>
      ) : null}
      {scoreStale ? (
        <p className="mt-2 text-xs text-amber-200">
          Saved score {storedReadinessScore} is behind the current{" "}
          {readinessScore}. Publication uses the current score. Update the saved
          score without rewriting the approved narrative.
        </p>
      ) : null}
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
      {eligibility && eligibility.blockers.length > 0 ? (
        <div className="mt-4">
          <p className="font-hud text-xs uppercase text-amber-200">
            Required to publish
          </p>
          <ul className="mt-2 space-y-1 text-sm text-white/80">
            {eligibility.blockers.map((item) => (
              <li key={item.code}>
                {item.href ? (
                  <a href={item.href} className="text-electric hover:underline">
                    {item.message}
                  </a>
                ) : (
                  item.message
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {readiness && readiness.missingItems.length > 0 ? (
        <div className="mt-4">
          <p className="font-hud text-xs uppercase text-muted">
            Optional ways to strengthen evidence
          </p>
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
    <div
      className="rounded-sm border border-white/10 p-2"
      data-readiness-dimension={label.toLowerCase()}
      data-readiness-dimension-value={value}
    >
      <p className="text-xs text-muted">{label}</p>
      <p className="font-hud text-lg text-white">{value}</p>
    </div>
  );
}
