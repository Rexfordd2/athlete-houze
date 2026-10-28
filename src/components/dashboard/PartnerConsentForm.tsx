"use client";

import { useEffect, useState } from "react";
import {
  clearRejectedPairingCookie,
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

export function DiscardPairingCookie() {
  useEffect(() => {
    void clearRejectedPairingCookie();
  }, []);
  return null;
}

export function PartnerConsentControls({
  sourceApp,
  product,
  athleteId,
  evidence,
  grant,
  canConsent,
  pairingCode,
  pairingExpiresAt,
}: {
  sourceApp: string;
  product: string;
  athleteId: string;
  evidence: readonly string[];
  grant: ConsentGrant | null;
  canConsent: boolean;
  pairingCode?: string | null;
  pairingExpiresAt?: string | null;
}) {
  const [step, setStep] = useState<"choose" | "review">("choose");
  const [categories, setCategories] = useState<string[]>([]);
  const [purpose, setPurpose] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [backfill, setBackfill] = useState<"" | "yes" | "no">("");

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
          Saving consent does not mark this source Connected.
        </p>
      ) : (
        <p className="text-xs text-muted" data-consent-status="none">
          No consent grant is stored for {product}. Nothing is shared until you review and confirm.
        </p>
      )}
      {pairingCode ? (
        <p className="text-sm text-white" data-pairing-code={sourceApp}>
          Pairing code <code>{pairingCode}</code>
          {pairingExpiresAt ? `, expires ${pairingExpiresAt.slice(0, 19)} UTC` : ""}. Use it once in {product}.
        </p>
      ) : null}
      {grant?.status === "active" ? (
        <form action={revokePartnerConnection}>
          <input type="hidden" name="sourceApp" value={sourceApp} />
          <button
            type="submit"
            className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Revoke consent and disconnect {product}
          </button>
        </form>
      ) : null}
      {step === "choose" ? (
        <div className="space-y-3">
          <fieldset className="space-y-2">
            <legend className="text-xs text-white">Evidence to share</legend>
            {evidence.map((category) => (
              <label key={category} className="flex min-h-11 items-center gap-2 text-sm text-white/80">
                <input
                  type="checkbox"
                  checked={categories.includes(category)}
                  onChange={(event) => {
                    setCategories((current) =>
                      event.target.checked
                        ? [...current, category]
                        : current.filter((item) => item !== category),
                    );
                  }}
                />
                {EVIDENCE_LABELS[category] ?? category}
              </label>
            ))}
          </fieldset>
          <label className="block space-y-1 text-xs text-white">
            Purpose
            <input
              value={purpose}
              minLength={8}
              maxLength={280}
              onChange={(event) => setPurpose(event.target.value)}
              className="min-h-11 w-full border border-white/20 bg-black px-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1 text-xs text-white">
            Expiration (UTC date)
            <input
              value={expiresAt}
              type="date"
              onChange={(event) => setExpiresAt(event.target.value)}
              className="min-h-11 w-full border border-white/20 bg-black px-2 text-sm text-white"
            />
          </label>
          <fieldset className="space-y-2">
            <legend className="text-xs text-white">Historical backfill</legend>
            <label className="flex min-h-11 items-center gap-2 text-sm text-white/80">
              <input
                type="radio"
                name={`backfill-${sourceApp}`}
                checked={backfill === "no"}
                onChange={() => setBackfill("no")}
              />
              Do not import earlier records
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm text-white/80">
              <input
                type="radio"
                name={`backfill-${sourceApp}`}
                checked={backfill === "yes"}
                onChange={() => setBackfill("yes")}
              />
              Allow earlier records
            </label>
          </fieldset>
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-sm bg-gold px-3 text-sm text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            onClick={() => {
              if (categories.length === 0 || purpose.trim().length < 8 || !expiresAt || !backfill) return;
              setStep("review");
            }}
          >
            Review consent
          </button>
        </div>
      ) : (
        <form action={grantPartnerConnection} className="space-y-3">
          <input type="hidden" name="sourceApp" value={sourceApp} />
          <input type="hidden" name="athleteId" value={athleteId} />
          <input type="hidden" name="purpose" value={purpose.trim()} />
          <input type="hidden" name="expiresAt" value={expiresAt} />
          <input type="hidden" name="historicalBackfill" value={backfill} />
          {categories.map((category) => (
            <input key={category} type="hidden" name="evidence" value={category} />
          ))}
          <p className="text-sm text-white/80">
            {product} may receive {categories.map((category) => EVIDENCE_LABELS[category] ?? category).join(", ")}{" "}
            through {expiresAt} UTC. Historical backfill {backfill === "yes" ? "is allowed" : "is not allowed"}.
            Purpose: {purpose.trim()}.
          </p>
          <label className="flex min-h-11 items-center gap-2 text-sm text-white">
            <input type="checkbox" name="confirmConsent" value="yes" required />
            I confirm this consent for the selected athlete
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="inline-flex min-h-11 items-center rounded-sm bg-gold px-3 text-sm text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Save consent and create pairing code
            </button>
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-3 text-sm text-white"
              onClick={() => setStep("choose")}
            >
              Edit choices
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
