import { GlassPanel } from "@/components/ui/GlassPanel";
import type { PassportProofCardRow } from "@/db/schema/passport";

interface MomentumProofCardsProps {
  proofCards: PassportProofCardRow[];
}

export function MomentumProofCards({ proofCards }: MomentumProofCardsProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Momentum Proof Cards
      </p>
      {proofCards.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          No proof cards yet. Generate proof cards from completed actions and momentum data.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {proofCards.map((card) => (
            <li
              key={card.id}
              className="rounded-sm border border-white/10 p-4"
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
            </li>
          ))}
        </ul>
      )}
    </GlassPanel>
  );
}
