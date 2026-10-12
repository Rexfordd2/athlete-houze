import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  acceptCommercialCase,
  acceptComplimentaryCase,
  canOperatorAccept,
  computeClock,
  createInitialCaseState,
} from "@/lib/launch-fulfillment/lifecycle";

const approved = createInitialCaseState({
  athleteId: "a",
  accessPath: "commercial_reservation",
  intakeCompletedAt: "2026-10-08T13:00:00Z",
  consentCompletedAt: "2026-10-08T13:00:00Z",
});

describe("paid operator Proof Sprint lifecycle", () => {
  it("requires a paid case path and checked intake before acceptance", () => {
    expect(approved.paymentRequired).toBe(true);
    expect(canOperatorAccept(approved)).toBe(true);
    const done = acceptCommercialCase(approved, {
      acceptedAt: new Date("2026-10-08T14:00:00Z"),
    });
    expect(done.operatorAcceptedAt).toBe("2026-10-08T14:00:00.000Z");
    expect(done.dueAt).toBe("2026-10-11T14:00:00.000Z");
    expect(acceptCommercialCase(done, {})).toBe(done);
    expect(acceptComplimentaryCase(approved, {})).toBe(approved);
  });

  it("does not start a paid deadline from payment alone", () => {
    const noConsent = createInitialCaseState({
      athleteId: "a",
      accessPath: "commercial_reservation",
      intakeCompletedAt: "2026-10-08T13:00:00Z",
    });
    expect(canOperatorAccept(noConsent)).toBe(false);
    expect(acceptCommercialCase(noConsent, {})).toBe(noConsent);
    expect(computeClock({ state: noConsent }).dueAt).toBeNull();
  });

  it("stages paid enrollment under operator authentication only", () => {
    const root = process.cwd();
    const read = (p: string) => readFileSync(path.join(root, p), "utf8");
    const actions = read("src/app/actions/proof-sprint-case-actions.ts");
    const store = read("src/lib/launch-fulfillment/store.ts");
    const claim = read("src/lib/auth/claim-and-save-board.ts");
    expect(actions).toContain("requireAuthenticatedOperator");
    expect(actions).toContain("requireCommercialProofSprintEligibility");
    expect(actions).not.toContain("assertDemoMutationAllowed");
    expect(store).toContain('paymentStatus: "not_collected"');
    expect(store).toContain('eq(foundingAthletePackages.paymentStatus, "not_collected")');
    expect(claim).not.toContain("ensureComplimentaryProofSprintCase(");
    expect(read("src/lib/launch-fulfillment/commercial-eligibility.ts")).toContain("guardianAcknowledged");
  });
});
