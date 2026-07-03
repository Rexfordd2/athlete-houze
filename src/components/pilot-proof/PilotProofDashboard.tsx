import { PilotCohortSummary } from "./PilotCohortSummary";
import { PilotFunnel } from "./PilotFunnel";
import { AssessmentEventsTable } from "./AssessmentEventsTable";
import { FoundingPackagesTable } from "./FoundingPackagesTable";
import { SponsorReadinessPanel } from "./SponsorReadinessPanel";
import { InvestorProofSummaryPanel } from "./InvestorProofSummary";
import { PilotProofActions } from "./PilotProofActions";
import type { PilotProofDashboard } from "@/lib/pilot-proof/types";

interface PilotProofDashboardProps {
  dashboard: PilotProofDashboard;
  mutationsEnabled?: boolean;
}

export function PilotProofDashboard({
  dashboard,
  mutationsEnabled = true,
}: PilotProofDashboardProps) {
  return (
    <div className="space-y-8">
      <PilotCohortSummary cohort={dashboard.cohort} counts={dashboard.counts} />

      <section className="grid gap-4 lg:grid-cols-2">
        <PilotFunnel funnel={dashboard.conversionFunnel} />
        <InvestorProofSummaryPanel
          summary={dashboard.investorProofSummary}
          metrics={dashboard.latestMetrics}
          missingItems={dashboard.missingProofItems}
        />
      </section>

      <PilotProofActions
        cohortId={dashboard.cohort?.id ?? null}
        mutationsEnabled={mutationsEnabled}
      />

      <section className="grid gap-4 lg:grid-cols-2">
        <AssessmentEventsTable
          events={dashboard.assessmentEvents}
          registrations={dashboard.registrations}
        />
        <FoundingPackagesTable packages={dashboard.foundingPackages} />
      </section>

      <SponsorReadinessPanel records={dashboard.sponsorReadinessRecords} />
    </div>
  );
}
