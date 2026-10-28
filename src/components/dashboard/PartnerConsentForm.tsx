import {
  grantPartnerConnection,
  revokePartnerConnection,
} from "@/app/actions/partner-consent-actions";
import type { ConsentGrant } from "@/lib/integrations/partner-access";

const EVIDENCE_LABELS: Record<string, string> = {
  athlete_profile_summary: "Profile summary",
  verified_recruiting_activity: "Recruiting activity",
  sport_video_metadata: "Film metadata",
  training_session_summary: "Training session summary",
  performance_assessment: "Performance assessment",
  team_schedule_summary: "Schedule summary",
};

export function PartnerConsentControls({
  sourceApp,
  product,
  athleteId,
  evidence,
  grant,
  canConsent,
}: {
  sourceApp: string;
  product: string;
  athleteId: string;
  evidence: readonly string[];
  grant: ConsentGrant | null;
  canConsent: boolean;
}) {
  if (!canConsent) {
    return (
      <p className="text-xs text-muted">
        Only the athlete or an authorized guardian can grant or revoke this connection.
      </p>
    );
  }

  return (
    <div className="space-y-3 border-t border-white/10 pt-3">
      {grant ? (
        <p className="text-xs text-muted" data-consent-status={grant.status}>
          Consent {grant.status}
          {grant.expiresAt ? `, through ${grant.expiresAt.slice(0, 10)} UTC` : ""}. Categories:{" "}
          {grant.evidenceCategories.map((category) => EVIDENCE_LABELS[category] ?? category).join(", ")}.
          Historical backfill {grant.historicalBackfill ? "is allowed" : "is not allowed"}.
        </p>
      ) : (
        <p className="text-xs text-muted" data-consent-status="none">
          No consent grant is stored for {product}. Nothing is shared until you choose categories below.
        </p>
      )}
      {grant?.status === "active" ? (
        <form action={revokePartnerConnection}>
          <input type="hidden" name="sourceApp" value={sourceApp} />
          <button
            type="submit"
            className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Disconnect {product}
          </button>
        </form>
      ) : null}
      <form action={grantPartnerConnection} className="space-y-3">
        <input type="hidden" name="sourceApp" value={sourceApp} />
        <input type="hidden" name="athleteId" value={athleteId} />
        <fieldset className="space-y-2">
          <legend className="text-xs text-white">Evidence to share</legend>
          {evidence.map((category) => (
            <label key={category} className="flex min-h-11 items-center gap-2 text-sm text-white/80">
              <input type="checkbox" name="evidence" value={category} />
              {EVIDENCE_LABELS[category] ?? category}
            </label>
          ))}
        </fieldset>
        <label className="block space-y-1 text-xs text-white">
          Purpose
          <input
            name="purpose"
            required
            minLength={8}
            maxLength={280}
            className="min-h-11 w-full border border-white/20 bg-black px-2 text-sm text-white"
          />
        </label>
        <label className="block space-y-1 text-xs text-white">
          Expiration
          <input
            name="expiresAt"
            type="date"
            required
            className="min-h-11 w-full border border-white/20 bg-black px-2 text-sm text-white"
          />
        </label>
        <fieldset className="space-y-2">
          <legend className="text-xs text-white">Historical backfill</legend>
          <label className="flex min-h-11 items-center gap-2 text-sm text-white/80">
            <input type="radio" name="historicalBackfill" value="no" required />
            Do not import earlier records
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm text-white/80">
            <input type="radio" name="historicalBackfill" value="yes" />
            Allow earlier records
          </label>
        </fieldset>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-sm bg-gold px-3 text-sm text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Review and connect {product}
        </button>
      </form>
    </div>
  );
}
