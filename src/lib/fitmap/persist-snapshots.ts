import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import type { FitMapEvaluationSnapshot } from "./engine/types";
import type { FitMapSnapshotStore, PersistedFitMapSnapshot } from "./snapshot-store.types";

export async function persistFitMapSnapshots(input: {
  store: FitMapSnapshotStore;
  sessionId: string;
  athleteId?: string | null;
  evaluations: FitMapEvaluationSnapshot[];
}): Promise<{
  saved: PersistedFitMapSnapshot[];
  skippedReason: "none" | "schema_not_ready" | "empty";
}> {
  if (input.evaluations.length === 0) {
    return { saved: [], skippedReason: "empty" };
  }

  const athleteId = isOwnedAthleteUuid(input.athleteId) ? input.athleteId! : null;
  const saved: PersistedFitMapSnapshot[] = [];

  try {
    for (const evaluation of input.evaluations) {
      saved.push(
        await input.store.insert({
          sessionId: input.sessionId,
          athleteId,
          evaluation,
        }),
      );
    }
    return { saved, skippedReason: "none" };
  } catch (error) {
    if (isSchemaNotReadyError(error)) {
      return { saved, skippedReason: "schema_not_ready" };
    }
    throw error;
  }
}
