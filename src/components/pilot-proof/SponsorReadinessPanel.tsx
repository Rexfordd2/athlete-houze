import { GlassPanel } from "@/components/ui/GlassPanel";
import type { SafeSponsorReadinessRecord } from "@/lib/pilot-proof/types";

interface SponsorReadinessPanelProps {
  records: SafeSponsorReadinessRecord[];
}

export function SponsorReadinessPanel({ records }: SponsorReadinessPanelProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Sponsor Readiness
      </p>
      {records.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          No sponsor readiness records. Generate from passport data when ready.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {records.map((record) => (
            <div key={record.id} className="rounded-sm border border-white/10 p-4">
              <div className="flex items-center justify-between">
                <p className="font-hud text-sm text-white">{record.readinessKey}</p>
                <span className="font-hud text-xs uppercase text-gold">
                  {record.status}
                </span>
              </div>
              {record.brandSafeSummary ? (
                <p className="mt-2 text-sm text-muted">{record.brandSafeSummary}</p>
              ) : null}
              {record.sponsorCategories.length > 0 ? (
                <p className="mt-2 text-xs text-muted">
                  Categories: {record.sponsorCategories.join(", ")}
                </p>
              ) : null}
              {record.recommendedCampaignTypes.length > 0 ? (
                <p className="mt-1 text-xs text-muted">
                  Campaigns: {record.recommendedCampaignTypes.join(", ")}
                </p>
              ) : null}
              {record.missingItems.length > 0 ? (
                <p className="mt-2 text-xs text-amber-400/80">
                  Missing: {record.missingItems.join(", ")}
                </p>
              ) : null}
              {record.riskFlags.length > 0 ? (
                <p className="mt-1 text-xs text-muted">
                  Risk flags: {record.riskFlags.join(", ")}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </GlassPanel>
  );
}
