import Link from "next/link";
import { requireOperatorUiPage } from "@/lib/dev/require-operator-ui";
import { CollegeCoverageClient } from "@/components/fitmap/CollegeCoverageClient";

export const dynamic = "force-dynamic";

export default async function CollegeCoveragePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  await requireOperatorUiPage(await searchParams);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Operator / founder
          </p>
          <h2 className="mt-1 font-display text-3xl text-white">College universe coverage</h2>
          <p className="mt-1 text-sm text-muted">
            Source counts and reconciliation exceptions. This page does not mark Recruiting
            FitMap live.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="font-hud text-sm uppercase tracking-wider text-muted hover:text-white"
        >
          ← Back to Momentum
        </Link>
      </div>
      <CollegeCoverageClient />
    </div>
  );
}
