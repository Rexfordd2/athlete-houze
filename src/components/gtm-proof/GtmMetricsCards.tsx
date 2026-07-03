import type { SafeGtmProofMetrics } from "@/lib/gtm-proof/types";
import { GlassPanel } from "@/components/ui/GlassPanel";

interface GtmMetricsCardsProps {
  metrics: SafeGtmProofMetrics | null;
}

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(0)}`;
}

export function GtmMetricsCards({ metrics }: GtmMetricsCardsProps) {
  if (!metrics) {
    return (
      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          GTM Proof Metrics
        </p>
        <p className="mt-2 text-sm text-muted">
          No metrics snapshot yet. Run Compute GTM Metrics to generate one.
        </p>
      </GlassPanel>
    );
  }

  const cards = [
    { label: "Interviews", value: metrics.interviewsCompletedCount },
    { label: "Qualified Contacts", value: metrics.qualifiedContactsCount },
    { label: "Founding Reservations", value: metrics.foundingReservationsCount },
    { label: "Active Packages", value: metrics.activePackagesCount },
    { label: "Published Passports", value: metrics.publishedPassportsCount },
    { label: "Pilot Commitments", value: metrics.pilotCommitmentsCount },
    { label: "Sponsor Pipeline", value: metrics.sponsorPipelineCount },
    { label: "Sponsor LOIs", value: metrics.sponsorLoiCount },
    { label: "Confirmed Revenue", value: formatCents(metrics.confirmedRevenueCents) },
    { label: "Pipeline Value", value: formatCents(metrics.pipelineValueCents) },
  ];

  return (
    <section>
      <p className="mb-4 font-hud text-xs uppercase tracking-[0.2em] text-muted">
        GTM Proof Metrics · {metrics.metricDate}
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {cards.map((card) => (
          <GlassPanel key={card.label} className="p-4">
            <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
              {card.label}
            </p>
            <p className="mt-1 font-display text-2xl text-white">{card.value}</p>
          </GlassPanel>
        ))}
      </div>
    </section>
  );
}
