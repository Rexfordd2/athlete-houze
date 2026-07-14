import { GlassPanel } from "@/components/ui/GlassPanel";
import type {
  FootballContactReadiness,
  FootballPublicSchoolCard,
} from "@/lib/football-lead-magnet/types";
import { cn } from "@/lib/cn";

const READINESS_STYLES: Record<FootballContactReadiness, string> = {
  "Ready to Contact": "border-emerald-500/35 bg-emerald-500/10 text-emerald-100",
  "Contact Carefully": "border-amber-500/35 bg-amber-500/10 text-amber-100",
  "Build First": "border-white/20 bg-white/5 text-muted",
};

interface FootballSchoolCardProps {
  card: FootballPublicSchoolCard;
  index: number;
}

/** Anonymous-safe school card — never shows raw contact URLs or private fields. */
export function FootballSchoolCard({ card, index }: FootballSchoolCardProps) {
  return (
    <GlassPanel className="flex h-full flex-col gap-3 border border-white/10 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Preview #{index + 1}
          </p>
          <h3 className="break-words font-display text-lg text-white">
            {card.organization}
          </h3>
          <p className="text-sm text-muted">
            {card.level} · {card.location}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-sm border px-2 py-1 text-[10px] uppercase tracking-wider",
            READINESS_STYLES[card.readiness],
          )}
        >
          {card.readiness}
        </span>
      </div>

      <dl className="grid gap-2 text-sm">
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">Why it may fit</dt>
          <dd className="mt-0.5 text-white/90">{card.whyItMayFit}</dd>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Fit tier</dt>
            <dd className="mt-0.5 text-white/90">{card.fitTier}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Source quality</dt>
            <dd className="mt-0.5 text-white/90">{card.sourceQuality}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Contact-path type</dt>
            <dd className="mt-0.5 text-white/90">{card.contactPathType}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Verification</dt>
            <dd className="mt-0.5 text-white/90">{card.verification}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Last verified</dt>
            <dd className="mt-0.5 text-white/90">{card.lastVerified}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Missing proof</dt>
            <dd className="mt-0.5 text-white/90">{card.missingProof}</dd>
          </div>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">Next action</dt>
          <dd className="mt-0.5 text-white/90">{card.nextAction}</dd>
        </div>
      </dl>

      {card.warnings.length > 0 ? (
        <ul className="space-y-1 rounded-sm border border-amber-500/25 bg-amber-500/5 p-3 text-sm text-amber-100/90">
          {card.warnings.map((warning) => (
            <li key={warning}>· {warning}</li>
          ))}
        </ul>
      ) : null}

      <p className="mt-auto text-xs text-muted">
        Official contact pages unlock after you save — we never show a bulk contact list
        or private numbers here.
      </p>
    </GlassPanel>
  );
}
