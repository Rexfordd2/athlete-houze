import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { getOwnershipStore } from "@/lib/auth";
import { AthleteOverviewHome } from "@/components/athlete-houze/AthleteOverviewHome";
import { buildAthleteOverviewModel } from "@/lib/athlete-experience";
import {
  buildReadyToActChecklist,
  decideRecruitingNextAction,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  const athleteId = access.athleteId;
  if (athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/access-denied");
  }

  const ownedAthleteRecord = await getOwnershipStore().findAthleteById(athleteId);
  const primaryAction = decideRecruitingNextAction({ sessionId: null });
  const readyChecklist = buildReadyToActChecklist({ sessionId: null });
  const overviewModel = buildAthleteOverviewModel({
    athleteDisplayName: ownedAthleteRecord?.displayName ?? "Athlete",
    primaryAction,
    readyChecklist,
    sessionId: null,
  });

  return <AthleteOverviewHome model={overviewModel} />;
}
