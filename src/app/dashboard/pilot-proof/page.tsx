import Link from "next/link";
import { db } from "@/db/client";
import { PilotProofDashboard } from "@/components/pilot-proof/PilotProofDashboard";
import { getPilotProofDashboard } from "@/lib/pilot-proof";
import { getDeploymentReadiness } from "@/lib/deployment";
import { requireOperatorUiPage } from "@/lib/dev/require-operator-ui";

export const dynamic = "force-dynamic";

export default async function PilotProofPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  await requireOperatorUiPage(await searchParams);
  const deployment = getDeploymentReadiness();
  const dashboard = await getPilotProofDashboard(db, {});

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Pilot Proof
          </p>
          <h2 className="mt-1 font-display text-3xl text-white">
            Revenue Wedge Layer
          </h2>
          <p className="mt-1 text-sm text-muted">
            Assessment → Passport → Momentum Proof → Shareable Opportunity → Sponsor readiness.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="font-hud text-sm uppercase tracking-wider text-muted hover:text-white"
        >
          ← Back to Momentum
        </Link>
      </div>

      <PilotProofDashboard
        dashboard={dashboard}
        mutationsEnabled={deployment.demoMutationsEnabled}
      />
    </div>
  );
}
