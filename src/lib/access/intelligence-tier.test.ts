import { describe, expect, it } from "vitest";
import { intelligenceTierForGrants } from "./intelligence-tier";
import type { AccessGrant } from "@/lib/access";

const date = new Date("2026-10-08T22:00:00Z");
const at = (endsAt: string): AccessGrant => ({
  subjectType: "athlete",
  subjectId: "athlete-A",
  planCode: "proof_sprint_trial",
  status: "active",
  source: "trial",
  startsAt: "2026-10-08T20:00:00Z",
  endsAt,
});

describe("Athlete Intelligence tier isolation", () => {
  it("is free basic without a paid grant or grandfathered case", () => {
    expect(intelligenceTierForGrants({ grants: [], complimentaryCase: null, now: date })).toBe("basic");
  });
  it("grants cross-source for a currently effective trial", () => {
    expect(intelligenceTierForGrants({
      grants: [at("2026-12-07T20:00:00Z")],
      complimentaryCase: null,
      now: date,
    })).toBe("premium");
  });
  it("expires at the exact exclusive 60-day boundary", () => {
    expect(intelligenceTierForGrants({
      grants: [at("2026-12-07T20:00:00Z")],
      complimentaryCase: null,
      now: new Date("2026-12-07T20:00:00Z"),
    })).toBe("basic");
  });
  it("preserves approved existing complimentary cohort access", () => {
    expect(intelligenceTierForGrants({
      grants: [],
      complimentaryCase: { paymentStatus: "comped", state: { accessPath: "complimentary_team", operatorAcceptedAt: "2026-09-06T13:00:00Z" } },
      now: date,
    })).toBe("premium");
  });
  it("does not grant premium access for unaccepted automatically created comped offers", () => {
    expect(intelligenceTierForGrants({
      grants: [],
      complimentaryCase: { paymentStatus: "comped", state: { accessPath: "complimentary_team", operatorAcceptedAt: null } },
      now: date,
    })).toBe("basic");
  });

  it("never grants to a comped commercial case, refunded case, or mere unpaid note", () => {
    for (const paymentStatus of ["refunded", "not_collected", "paid_offline"]) {
      expect(intelligenceTierForGrants({
        grants: [],
        complimentaryCase: { paymentStatus, state: { accessPath: "complimentary_team" } },
        now: date,
      })).toBe("basic");
    }
    expect(intelligenceTierForGrants({
      grants: [],
      complimentaryCase: { paymentStatus: "comped", state: { accessPath: "commercial_reservation" } },
      now: date,
    })).toBe("basic");
  });
});
