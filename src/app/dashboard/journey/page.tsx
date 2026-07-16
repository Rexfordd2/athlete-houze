import { db } from "@/db/client";
import { AthleteJourneyOverview } from "@/components/journey/AthleteJourneyOverview";
import { loadJourneyOverview } from "@/lib/athlete-journey";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AthleteJourneyPage() {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/setup");
  }

  const overview = await loadJourneyOverview(
    db,
    {
      authorizedAthleteId: access.athleteId,
      audience: "athlete_self",
      actorLabel: "dashboard:journey",
    },
    {
      filmStatus: null,
      board: {
        interpretingCommitment: true,
      },
    },
  );

  return <AthleteJourneyOverview overview={overview} />;
}
