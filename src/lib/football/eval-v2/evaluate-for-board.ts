import "server-only";

import { evaluateFitMap } from "@/lib/fitmap/engine/evaluate";
import type { EvaluateFitMapInput } from "@/lib/fitmap/engine/types";
import { getFootballIdentityStore } from "../identity/get-store";
import { getProgramFootballObservationStore } from "../observations/get-store";
import { evaluateFootballFitV2 } from "./evaluate";
import type { FootballFitV2Result } from "./types";

export async function evaluateFitMapForBoardV2(input: {
  sessionId: string;
  athleteId?: string | null;
  targets: Array<{
    id: string;
    organizationId?: string | null;
    organizationName: string;
  }>;
  v1InputForTarget: (targetId: string) => EvaluateFitMapInput | null;
}): Promise<FootballFitV2Result[]> {
  const identity = await getFootballIdentityStore().getByOwner({
    athleteId: input.athleteId ?? null,
    sessionId: input.sessionId,
  });
  if (!identity) return [];

  const results: FootballFitV2Result[] = [];
  for (const target of input.targets) {
    const observations = await getProgramFootballObservationStore().listByProgram({
      organizationId: target.organizationId ?? target.id,
    });
    const v1Input = input.v1InputForTarget(target.id);
    const v1 = v1Input ? evaluateFitMap(v1Input) : null;
    const blocked = v1?.factors.some(
      (factor) =>
        factor.status === "conflict" &&
        factor.explanation.includes("hard constraint"),
    );
    results.push(
      evaluateFootballFitV2({
        athlete: identity,
        observations,
        hardConstraints: blocked ? v1Input?.preferences.hardConstraints : v1Input?.preferences.hardConstraints,
        programDivision: v1Input?.program?.division,
        programState: v1Input?.school?.state ?? v1Input?.program?.schoolState,
        programConference: v1Input?.program?.conference,
        organizationName: target.organizationName,
        targetId: target.id,
      }),
    );
  }
  return results;
}
