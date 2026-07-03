import { GtmMetricsCards } from "./GtmMetricsCards";
import { DiscoveryInterviewSummary } from "./DiscoveryInterviewSummary";
import { PartnerPipelineTable } from "./PartnerPipelineTable";
import { PilotCommitmentsTable } from "./PilotCommitmentsTable";
import { OutreachDraftsPanel } from "./OutreachDraftsPanel";
import { InvestorProofSummary } from "./InvestorProofSummary";
import { GtmProofActions } from "./GtmProofActions";
import type { GtmProofDashboard } from "@/lib/gtm-proof/types";

interface GtmProofDashboardProps {
  dashboard: GtmProofDashboard;
}

export function GtmProofDashboard({ dashboard }: GtmProofDashboardProps) {
  return (
    <div className="space-y-8">
      <GtmMetricsCards metrics={dashboard.latestMetrics} />

      <GtmProofActions />

      <DiscoveryInterviewSummary
        interviews={dashboard.discoveryInterviews}
        contactSummary={dashboard.contactSummary}
      />

      <InvestorProofSummary
        summary={dashboard.investorProofSummary}
        milestones={dashboard.conversionMilestones}
        missingItems={dashboard.missingProofChecklist}
      />

      <section className="grid gap-4 lg:grid-cols-2">
        <PartnerPipelineTable partners={dashboard.partnerPipeline} />
        <PilotCommitmentsTable commitments={dashboard.pilotCommitments} />
      </section>

      <OutreachDraftsPanel drafts={dashboard.outreachDrafts} />
    </div>
  );
}
