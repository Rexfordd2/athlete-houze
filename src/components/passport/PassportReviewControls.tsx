import { GlassPanel } from "@/components/ui/GlassPanel";
import { ReviewBadge } from "@/components/dashboard/ReviewBadge";
import type { AthletePassportRow } from "@/db/schema/passport";

interface PassportReviewControlsProps {
  passport: AthletePassportRow | null;
}

export function PassportReviewControls({ passport }: PassportReviewControlsProps) {
  if (!passport) {
    return (
      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Review Controls
        </p>
        <p className="mt-3 text-sm text-muted">Generate a passport draft to enable review.</p>
      </GlassPanel>
    );
  }

  const metadata = passport.metadata as { languageWarnings?: string[] } | undefined;

  return (
    <GlassPanel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Review Controls
        </p>
        <ReviewBadge
          approvalStatus={passport.approvalStatus}
          humanReviewRequired={passport.humanReviewRequired}
        />
      </div>
      <div className="mt-4 space-y-2 text-sm text-white/85">
        <p>
          <span className="text-muted">Status:</span>{" "}
          <span className="capitalize">{passport.status.replace("_", " ")}</span>
        </p>
        <p>
          <span className="text-muted">Review:</span>{" "}
          <span className="capitalize">
            {passport.approvalStatus.replaceAll("_", " ")}
          </span>
        </p>
        <p>
          <span className="text-muted">Visibility:</span> {passport.visibility}
        </p>
        {passport.reviewedBy ? (
          <p>
            <span className="text-muted">Reviewed by:</span> {passport.reviewedBy}
          </p>
        ) : null}
        {passport.publishedAt ? (
          <p>
            <span className="text-muted">Published:</span>{" "}
            {new Date(passport.publishedAt).toLocaleString()}
          </p>
        ) : null}
        {metadata?.languageWarnings && metadata.languageWarnings.length > 0 ? (
          <div className="mt-2 rounded-sm border border-amber-500/30 bg-amber-500/10 p-3">
            <p className="font-hud text-xs uppercase text-amber-400">Language Warnings</p>
            <ul className="mt-1 text-xs text-amber-200/80">
              {metadata.languageWarnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </GlassPanel>
  );
}
