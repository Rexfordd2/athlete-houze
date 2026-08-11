import Link from "next/link";
import { db } from "@/db/client";
import { DemoDashboardView } from "@/components/demo/DemoDashboard";
import { getDemoDashboard } from "@/lib/demo";
import { getDeploymentReadiness } from "@/lib/deployment";
import { requireOperatorUiPage } from "@/lib/dev/require-operator-ui";

export const dynamic = "force-dynamic";

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  await requireOperatorUiPage(await searchParams);
  const deployment = getDeploymentReadiness();
  const dashboard = await getDemoDashboard(db, {});

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Founder Demo
          </p>
          <h2 className="mt-1 font-display text-3xl text-white">
            Demo Readiness Dashboard
          </h2>
          <p className="mt-1 text-sm text-muted">
            Command Center → AI Growth Staff → Passport → Pilot Proof → GTM Proof.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="font-hud text-sm uppercase tracking-wider text-muted hover:text-white"
        >
          ← Back to Momentum
        </Link>
      </div>

      <DemoDashboardView
        dashboard={dashboard}
        mutationsEnabled={deployment.demoMutationsEnabled}
        resetEnabled={deployment.demoResetEnabled}
      />
    </div>
  );
}
