import { DemandCrmSummary } from "@/components/athlete-houze/DemandCrmSummary";
import { PageShell } from "@/components/athlete-houze/PageShell";
import { requireOperatorUiPage } from "@/lib/dev/require-operator-ui";

export const dynamic = "force-dynamic";

export default async function FounderDemandCrmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  await requireOperatorUiPage(await searchParams);

  return (
    <PageShell
      navAudience="investor"
      label="Founder Tools · Internal only"
      title="Demand Validation CRM"
      subtitle="Founder/operator infrastructure — not part of the athlete-facing MVP."
    >
      <DemandCrmSummary />
    </PageShell>
  );
}
