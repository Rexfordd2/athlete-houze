import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { autopilotStaleAthlete } from "./stale-athlete";
import {
  DIRECTLY_SETTABLE_ACTION_STATUSES,
  isDirectlySettableActionStatus,
} from "./update-action-status";

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("autopilotStaleAthlete", () => {
  it("defers to authorization when the request names no athlete", () => {
    expect(
      autopilotStaleAthlete({ expectedAthleteId: undefined, actionAthleteId: A, activeAthleteId: B }),
    ).toBe(false);
  });

  it("flags a request opened for a different athlete than the action's", () => {
    expect(
      autopilotStaleAthlete({ expectedAthleteId: B, actionAthleteId: A, activeAthleteId: B }),
    ).toBe(true);
  });

  it("flags a request whose athlete is no longer the active one", () => {
    expect(
      autopilotStaleAthlete({ expectedAthleteId: A, actionAthleteId: A, activeAthleteId: B }),
    ).toBe(true);
    expect(
      autopilotStaleAthlete({ expectedAthleteId: A, actionAthleteId: A, activeAthleteId: null }),
    ).toBe(true);
  });

  it("accepts a request for the active athlete's own action", () => {
    expect(
      autopilotStaleAthlete({ expectedAthleteId: A, actionAthleteId: A, activeAthleteId: A }),
    ).toBe(false);
  });
});

describe("directly settable statuses", () => {
  it("excludes completion and every review state", () => {
    expect([...DIRECTLY_SETTABLE_ACTION_STATUSES]).toEqual(["todo", "in_progress", "skipped"]);
    for (const status of ["completed", "submitted", "needs_review"] as const) {
      expect(isDirectlySettableActionStatus(status)).toBe(false);
    }
  });
});

describe("Autopilot mutation authorization wiring", () => {
  const route = read("src/app/api/autopilot-actions/[actionId]/status/route.ts");
  const actions = read("src/app/actions/autopilot-actions.ts");
  const complete = read("src/lib/autopilot/complete-action.ts");
  const status = read("src/lib/autopilot/update-action-status.ts");
  const review = read("src/lib/reviews/review-entity.ts");

  it("authorizes the customer route from the caller's session, not the demo flag", () => {
    expect(route).toContain("authorizeAutopilotActionWrite(actionId)");
    expect(route).toContain("autopilotActorFromAccess(access)");
    expect(route).not.toContain("assertDemoMutationsAllowed");
    expect(route).toContain("ownershipErrorResponse(error, request)");
  });

  it("repeats the relationship check inside every Autopilot write", () => {
    expect(complete).toContain("lockActorRelationship(tx, actor)");
    expect(complete.match(/actorStillAuthorized\(actor\)/g)?.length).toBeGreaterThanOrEqual(2);
    expect(status).toContain("actorStillAuthorized(actor)");
    expect(review).toContain("actorStillAuthorized(actor)");
  });

  it("passes the authorized actor from every server action that writes", () => {
    const writers = [
      "updateAutopilotActionStatus(",
      "completeAutopilotAction(",
      "submitForReview(",
      "approveEntity(",
      "rejectEntity(",
    ];
    for (const call of writers) expect(actions).toContain(call);
    // Status, complete, submit, and approve/reject for actions, agent runs and plans.
    expect(actions.match(/autopilotActorFromAccess\(access\)/g)?.length).toBe(9);
    expect(actions).toMatch(/metadata: parsed\.data,\s+actor,/);
  });

  it("never mutates an action by id alone", () => {
    for (const source of [complete, status]) {
      expect(source).not.toMatch(/\.where\(eq\(autopilotActions\.id, actionId\)\)/);
    }
  });
});
