import "server-only";

import { db } from "@/db/client";
import { loadAccessGrantsForSubject } from "@/lib/access/store";
import { getProofSprintCaseForAthlete } from "@/lib/launch-fulfillment/store";
import { syncTrialExpiryForAthlete } from "@/lib/launch/trial-activation-store";
import {
  intelligenceTierForGrants,
  type AthleteIntelligenceTier,
} from "./intelligence-tier";

/** Call ONLY after Clerk authentication and athlete relationship authorization. */
export async function resolveAthleteIntelligenceTier(input: {
  userId: string;
  athleteId: string;
}): Promise<AthleteIntelligenceTier> {
  // Expire past-due Proof Sprint grants on read so premium dies at endsAt
  // without requiring an operator click or cron.
  await syncTrialExpiryForAthlete(input.athleteId).catch(() => null);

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
