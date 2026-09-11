import { GlassPanel } from "@/components/ui/GlassPanel";
import type { PassportProofCardRow } from "@/db/schema/passport";
import {
  parseApprovedShareScope,
  proofCardShareState,
} from "@/lib/passport/approved-share-scope";

interface MomentumProofCardsProps {
  proofCards: PassportProofCardRow[];
  athleteId?: string;
  passportId?: string | null;
  metadata?: Record<string, unknown> | null;
}

const SHARE_STATE_LABEL: Record<
  "approved-share" | "rejected" | "excluded" | "pending",
  string
> = {
  "approved-share": "Approved for sharing",
  rejected: "Rejected — not shared",
  excluded: "Private — not in this review",
  pending: "Waiting for review",
};

export function MomentumProofCards({
  proofCards,
  athleteId,
  passportId,
  metadata,
}: MomentumProofCardsProps) {
  const scope =
    athleteId && passportId ? parseApprovedShareScope(metadata) : null;

  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Momentum Proof Cards
      </p>
      {athleteId && passportId && !scope ? (
        <p className="mt-2 text-sm text-amber-200" role="status">
          Review required before sharing. These cards stay private until a
          reviewer approves the exact selection.
        </p>
      ) : null}
      {proofCards.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          No proof cards yet. Generate proof cards from completed actions and momentum data.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {proofCards.map((card) => {
            const shareState =
              athleteId && passportId
                ? proofCardShareState(
                    card,
                    { athleteId, passportId },
                    scope,
                  )
                : "pending";
            return (
              <li
                key={card.id}
                className="rounded-sm border border-white/10 p-4"
                data-proof-card-id={card.id}
                data-proof-card-share-state={shareState}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-white">{card.title}</p>
                  <span className="font-hud text-xs uppercase text-gold">
                    {card.proofType}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">{card.summary}</p>
                {card.metricLabel && card.metricValue ? (
                  <p className="mt-2 text-xs text-electric">
                    {card.metricLabel}: {card.metricValue}
                  </p>
                ) : null}
                <p className="mt-2 font-hud text-[10px] uppercase tracking-[0.16em] text-white/55">
                  {SHARE_STATE_LABEL[shareState]}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </GlassPanel>
  );
}
