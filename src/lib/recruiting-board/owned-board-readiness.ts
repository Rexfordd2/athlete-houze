import type { RecruitingJobStatus } from "./types";
import { isRecruitingBuildSuccessStatus } from "./types";

/**
 * Server-authoritative owned-board readiness for cold first-paint.
 *
 * Priority:
 * 1. Persisted Best 25 rows → ready (outranks stale pending/running/failed)
 * 2. Status completed / completed_empty with zero targets → empty
 * 3. Optional metadata degraded on an otherwise durable board → degraded
 * 4. Pending/running with no durable board → building
 * 5. Failed with no durable board → no ready/building/empty state
 *    (callers keep status "failed" for retry UX)
 */
export type OwnedBoardReadinessState =
  | "ready"
  | "empty"
  | "building"
  | "degraded";

export type OwnedBoardReadiness = {
  /** Present for ready / empty / building / degraded. Omitted for failed-without-board. */
  state?: OwnedBoardReadinessState;
  /**
   * Status projected for client consumers.
   * Durable boards (targets present, or completed empty) project a success
   * status even when the lifecycle column is stale.
   */
  clientStatus: RecruitingJobStatus;
  building: boolean;
  hasDurableBoard: boolean;
};

export function resolveOwnedBoardReadiness(input: {
  status: RecruitingJobStatus;
  best25Count: number;
  optionalDegraded?: boolean;
}): OwnedBoardReadiness {
  const best25Count = Math.max(0, input.best25Count);
  const hasTargets = best25Count > 0;
  const lifecycleCompleted = isRecruitingBuildSuccessStatus(input.status);
  const hasDurableBoard = hasTargets || lifecycleCompleted;

  if (hasDurableBoard) {
    if (input.optionalDegraded) {
      return {
        state: "degraded",
        clientStatus: hasTargets ? "completed" : "completed_empty",
        building: false,
        hasDurableBoard: true,
      };
    }
    if (hasTargets) {
      return {
        state: "ready",
        clientStatus: "completed",
        building: false,
        hasDurableBoard: true,
      };
    }
    return {
      state: "empty",
      clientStatus: "completed_empty",
      building: false,
      hasDurableBoard: true,
    };
  }

  if (input.status === "pending" || input.status === "running") {
    return {
      state: "building",
      clientStatus: input.status,
      building: true,
      hasDurableBoard: false,
    };
  }

  // failed (or unknown) with no durable board — not ready, not empty, not building
  return {
    state: undefined,
    clientStatus: input.status === "failed" ? "failed" : input.status,
    building: false,
    hasDurableBoard: false,
  };
}
