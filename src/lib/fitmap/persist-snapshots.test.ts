import { beforeEach, describe, expect, it } from "vitest";
import { SchemaNotReadyError } from "@/lib/db/schema-readiness";
import { emptyPreferenceInput, evaluateFitMap } from "./engine/evaluate";
import { persistFitMapSnapshots } from "./persist-snapshots";
import {
  createMemoryFitMapSnapshotStore,
  resetMemoryFitMapSnapshotStoreForTests,
} from "./snapshot-store-memory";
import { evaluationToFactorsJson, parseStoredEvaluation } from "./snapshot-parse";
import type { FitMapSnapshotStore } from "./snapshot-store.types";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const OWNED_ATHLETE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function makeEvaluation() {
  return evaluateFitMap({
    preferences: emptyPreferenceInput({
      desiredLevels: ["college_fcs"],
      geography: ["TX"],
    }),
    boardTarget: {
      targetId: "org-1-1",
      organizationName: "North Plateau University",
    },
    now: new Date("2026-09-01T12:00:00.000Z"),
  });
}

describe("FitMap snapshot persist", () => {
  beforeEach(() => {
    resetMemoryFitMapSnapshotStoreForTests();
  });

  it("stores factor snapshots without an aggregate score or letter grade", async () => {
    const store = createMemoryFitMapSnapshotStore();
    const evaluation = makeEvaluation();
    const result = await persistFitMapSnapshots({
      store,
      sessionId: SESSION_ID,
      athleteId: OWNED_ATHLETE,
      evaluations: [evaluation],
    });

    expect(result.skippedReason).toBe("none");
    expect(result.saved).toHaveLength(1);
    expect(result.saved[0]?.athleteId).toBe(OWNED_ATHLETE);
    expect(result.saved[0]?.evaluation.factors.length).toBe(evaluation.factors.length);
    expect(JSON.stringify(result.saved)).not.toMatch(/fit_score|scoutingGrade|"grade":"A"/);

    const listed = await store.listBySession(SESSION_ID);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.evaluation.targetId).toBe("org-1-1");
  });

  it("does not attach anonymous web-athlete keys as athlete_id", async () => {
    const store = createMemoryFitMapSnapshotStore();
    const result = await persistFitMapSnapshots({
      store,
      sessionId: SESSION_ID,
      athleteId: "web-athlete-abc",
      evaluations: [makeEvaluation()],
    });
    expect(result.saved[0]?.athleteId).toBeNull();
  });

  it("skips writes when the 0022 schema is not ready", async () => {
    const store: FitMapSnapshotStore = {
      async insert() {
        throw new SchemaNotReadyError();
      },
      async listBySession() {
        return [];
      },
    };
    const result = await persistFitMapSnapshots({
      store,
      sessionId: SESSION_ID,
      evaluations: [makeEvaluation()],
    });
    expect(result.saved).toEqual([]);
    expect(result.skippedReason).toBe("schema_not_ready");
  });

  it("round-trips stored factor JSON without inventing scores", () => {
    const evaluation = makeEvaluation();
    const json = evaluationToFactorsJson(evaluation);
    const parsed = parseStoredEvaluation({
      contractVersion: evaluation.contractVersion,
      generatedAt: evaluation.generatedAt,
      staleAt: evaluation.staleAt,
      targetId: evaluation.targetId,
      factorsJson: json,
    });
    expect(parsed?.factors).toHaveLength(evaluation.factors.length);
    expect(parsed?.organizationName).toBe("North Plateau University");
    expect(JSON.stringify(json)).not.toContain("fit_score");
  });
});
