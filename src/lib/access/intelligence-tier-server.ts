import "server-only";

import { db } from "@/db/client";
import { loadAccessGrantsForSubject } from "@/lib/access/store";
import { getProofSprintCaseForAthlete } from "@/lib/launch-fulfillment/store";
import {
  intelligenceTierForGrants,
  type AthleteIntelligenceTier,
} from "./intelligence-tier";

/** Call ONLY after Clerk authentication and athlete relationship authorization. */
export async function resolveAthleteIntelligenceTier(input: {
  userId: string;
  athleteId: string;
}): Promise<AthleteIntelligenceTier> {
  const [grants, sprint] = await Promise.all([
    loadAccessGrantsForSubject(db, [
      { type: "user", id: input.userId },
      { type: "athlete", id: input.athleteId },
    ]),
    getProofSprintCaseForAthlete(input.athleteId),
  ]);
  return intelligenceTierForGrants({
    grants,
    complimentaryCase: sprint,
  });
}
