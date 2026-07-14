import { SupportTeamDashboard } from "@/components/support-team/SupportTeamDashboard";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { loadSupportTeamOverview } from "@/lib/support-team";

export const dynamic = "force-dynamic";

export default async function SupportTeamPage() {
  const overview = await loadSupportTeamOverview({
    athleteId: DEMO_ATHLETE_ID,
    athleteDisplayName: "Jaylen Carter",
    isYouth: true,
    principal: {
      kind: "athlete",
      athleteId: DEMO_ATHLETE_ID,
      label: "dashboard:support-team",
    },
    signals: {
      filmGap: true,
      academicFloorActive: true,
      coachVerifyNeeded: true,
      recoveryFloorActive: false,
      openBarrierDomains: ["academic_life_stability"],
      overdueReviewDays: 7,
    },
  });

  return <SupportTeamDashboard overview={overview} />;
}
