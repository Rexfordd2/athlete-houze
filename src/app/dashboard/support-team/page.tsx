import { SupportTeamDashboard } from "@/components/support-team/SupportTeamDashboard";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { loadSupportTeamOverview } from "@/lib/support-team";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { getOwnershipStore } from "@/lib/auth";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function SupportTeamPage() {
  const access = await requirePageAthleteAccess({
    resource: "support_team_manage",
  });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/setup");
  }

  const athlete = await getOwnershipStore().findAthleteById(access.athleteId);

  const overview = await loadSupportTeamOverview({
    athleteId: access.athleteId,
    athleteDisplayName: athlete?.displayName ?? "Athlete",
    isYouth: true,
    principal: {
      kind: "athlete",
      athleteId: access.athleteId,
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
