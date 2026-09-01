import Link from "next/link";
import { FitMapResearchReview } from "@/components/fitmap/FitMapResearchReview";
import { requireOperatorUiPage } from "@/lib/dev/require-operator-ui";

export const dynamic = "force-dynamic";

export default async function FitMapResearchPage({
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
          <h2 className="mt-1 font-display text-3xl text-white">
            FitMap research review
          </h2>
          <p className="mt-1 text-sm text-muted">
            Approve, correct, mark stale, or reject provider-backed program facts.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="font-hud text-sm uppercase tracking-wider text-muted hover:text-white"
        >
          ← Back to Momentum
        </Link>
      </div>
      <FitMapResearchReview />
    </div>
  );
}
