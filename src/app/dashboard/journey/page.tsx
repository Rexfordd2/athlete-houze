import { db } from "@/db/client";
import { AthleteJourneyOverview } from "@/components/journey/AthleteJourneyOverview";
import { loadJourneyOverview } from "@/lib/athlete-journey";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function AthleteJourneyPage() {
  const overview = await loadJourneyOverview(
    db,
    {
      authorizedAthleteId: DEMO_ATHLETE_ID,
      audience: "athlete_self",
      actorLabel: "dashboard:journey",
    },
    {
      // Honest defaults when Board session is not wired into Journey yet:
      // missing film stays a Gap signal only if Graph also lacks opportunity evidence.
      filmStatus: null,
      board: {
        interpretingCommitment: true,
      },
    },
  );

  return <AthleteJourneyOverview overview={overview} />;
}
