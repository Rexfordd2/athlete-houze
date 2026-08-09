"use client";

import { GlassPanel } from "@/components/ui/GlassPanel";
import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";
import type { PublicPreviewResult } from "@/lib/recruiting-board/public-preview-match";

function TargetCard({
  target,
}: {
  target: PublicPreviewResult["targets"][number];
}) {
  const sourceIsSafe = isSafeHttpUrl(target.sourceUrl);

  return (
    <GlassPanel className="flex h-full flex-col space-y-3 p-4">
      <div className="space-y-1">
        <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-gold">
          {target.divisionLabel}
        </p>
        <h3 className="font-display text-lg text-white">{target.organizationName}</h3>
        <p className="text-xs text-muted">{target.locationLabel}</p>
      </div>

      <dl className="grid gap-2 text-sm text-white/85">
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">Why it may fit</dt>
          <dd>{target.whyItMayFit}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">
            What we still do not know
          </dt>
          <dd>{target.stillUnknown}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">Contact path</dt>
          <dd>{target.contactPathLabel}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wider text-muted">Source check</dt>
          <dd>{target.verificationLabel}</dd>
        </div>
      </dl>

      <p className="text-sm text-muted">
        Next action: <span className="text-white/90">{target.nextAction}</span>
      </p>

      {sourceIsSafe ? (
        <a
          href={target.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-auto inline-flex min-h-11 items-center text-sm text-gold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Open official public source
        </a>
      ) : null}
    </GlassPanel>
  );
}

export function PublicPreviewResultView({ result }: { result: PublicPreviewResult }) {
  return (
    <div className="space-y-6">
      <GlassPanel className="space-y-2 border border-white/15 p-5">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          {result.dataSourceLabel}
        </p>
        {result.mode === "preview" ? (
          <p className="text-sm text-white/90">{result.summary}</p>
        ) : (
          <p className="text-sm text-white/90">{result.emptyStateMessage}</p>
        )}
        <p className="text-xs text-muted">
          Sources last re-checked {result.catalogCheckedAt}. Athlete Houze does not
          contact any program for you, and no roster spot, reply, or offer is implied.
        </p>
      </GlassPanel>

      {result.targets.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {result.targets.map((target) => (
            <TargetCard key={target.id} target={target} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
