import "server-only";

import { db } from "@/db/client";
import { loadApprovedAthleteEvidence } from "./approved-evidence";
import { buildAthleteMessageContext } from "./context";
import type { RecruitingIntakeInput } from "../types";

export async function loadAthleteMessageContext(
  intake: Partial<RecruitingIntakeInput> | null | undefined,
  athleteId: string | null | undefined,
) {
  const evidence = await loadApprovedAthleteEvidence(db, athleteId).catch(
    () => null,
  );
  return buildAthleteMessageContext(intake, evidence);
}
