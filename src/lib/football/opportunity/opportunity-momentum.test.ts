import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { derivePositionOpportunity, type PositionOpportunityEvidence } from "./derive";
import { deriveRecruitingMomentum, type RecruitingMomentumEvent } from "../momentum/derive";
import {
  createMemoryOpportunityMomentumStore,
  resetMemoryOpportunityMomentumStoreForTests,
} from "./store-memory";
import {
  OpportunityOwnershipError,
  isValidOpportunityOwner,
  normalizeOpportunityOwner,
} from "./ownership";

const OWNER_A = {
  athleteId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  sessionId: "11111111-1111-4111-8111-111111111111",
};
const OWNER_B = {
  athleteId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  sessionId: "22222222-2222-4222-8222-222222222222",
};

function evidence(
  kind: PositionOpportunityEvidence["evidenceKind"],
  extra: Partial<PositionOpportunityEvidence> = {},
): PositionOpportunityEvidence {
  return {
    ...OWNER_A,
    organizationId: "org-a",
    organizationName: "North Plateau",
    evidenceKind: kind,
    detail: extra.detail ?? "",
    sourceTitle: extra.sourceTitle ?? "Official page",
    sourceUrl: extra.sourceUrl ?? "https://example.edu/roster",
    verified: extra.verified ?? false,
    lastVerifiedAt: extra.lastVerifiedAt ?? "2026-08-20T00:00:00.000Z",
    ...extra,
  };
}

function event(
  eventType: RecruitingMomentumEvent["eventType"],
  extra: Partial<RecruitingMomentumEvent> = {},
): RecruitingMomentumEvent {
  return {
    ...OWNER_A,
    organizationId: "org-a",
    organizationName: "North Plateau",
    eventType,
    occurredAt: extra.occurredAt ?? "2026-08-20T00:00:00.000Z",
    detail: extra.detail ?? "",
    sourceTitle: extra.sourceTitle ?? null,
    sourceUrl: extra.sourceUrl ?? null,
    verified: extra.verified ?? true,
    ...extra,
  };
}

describe("position opportunity and recruiting momentum", () => {
  beforeEach(() => {
    resetMemoryOpportunityMomentumStoreForTests();
  });

  it("does not treat roster count alone as positional need", () => {
    const result = derivePositionOpportunity([
      evidence("roster_count", { detail: "12 scholarship players listed" }),
    ]);
    expect(result.status).toBe("unknown");
    expect(result.explanation.toLowerCase()).toContain("not evidence");
  });

  it("can create a direct recruiting signal from a verified film request", () => {
    const result = derivePositionOpportunity([
      evidence("athlete_recorded_film_info_request", { verified: true }),
    ]);
    expect(result.status).toBe("direct_recruiting_signal");
    expect(result.sourceLinks).toContain("https://example.edu/roster");
  });

  it("derives momentum only from stored events", () => {
    expect(deriveRecruitingMomentum([]).level).toBe(0);
    expect(deriveRecruitingMomentum([event("athlete_contacted")]).level).toBe(1);
    expect(deriveRecruitingMomentum([event("staff_replied")]).level).toBe(2);
    expect(deriveRecruitingMomentum([event("film_requested")]).level).toBe(3);
    expect(deriveRecruitingMomentum([event("camp_invite")]).level).toBe(4);
    expect(deriveRecruitingMomentum([event("offer_verified", { verified: true })]).level).toBe(5);
    expect(deriveRecruitingMomentum([event("no_response")]).level).toBe(0);
  });

  it("isolates opportunity and momentum across athletes", async () => {
    const store = createMemoryOpportunityMomentumStore();
    await store.addOpportunity(evidence("official_recruiting_statement", { verified: true }));
    await store.addMomentumEvent(event("staff_replied"));
    await store.addOpportunity({
      ...evidence("official_recruiting_statement", { verified: true }),
      ...OWNER_B,
      organizationId: "org-b",
    });
    const a = await store.listOpportunity({ ...OWNER_A, organizationId: "org-a" });
    const b = await store.listOpportunity({ ...OWNER_B, organizationId: "org-a" });
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(0);
  });

  it("registers additive migration 0036 without a writable momentum_level column", () => {
    const sql = readFileSync(
      path.join(process.cwd(), "src/db/migrations/0036_position_opportunity_and_momentum.sql"),
      "utf8",
    );
    const schema = readFileSync(
      path.join(process.cwd(), "src/db/schema/opportunity-momentum.ts"),
      "utf8",
    );
    expect(sql).toContain("recruiting_position_opportunity_evidence");
    expect(sql).toContain("recruiting_momentum_events");
    expect(sql).not.toContain("momentum_level");
    expect(sql).not.toContain("DROP TABLE");
    expect(sql).toMatch(/Do not run on production without review/);
    expect(sql).toContain("recruiting_position_opportunity_owner_chk");
    expect(sql).toContain("recruiting_momentum_events_owner_chk");
    expect(sql.match(/"athlete_id" IS NOT NULL OR "recruiting_session_id" IS NOT NULL/g)).toHaveLength(
      2,
    );
    expect(schema).toContain("recruiting_position_opportunity_owner_chk");
    expect(schema).toContain("recruiting_momentum_events_owner_chk");
  });

  it("accepts athlete-only, session-only, or both owners and rejects orphan rows", async () => {
    expect(isValidOpportunityOwner({ athleteId: OWNER_A.athleteId, sessionId: null })).toBe(true);
    expect(isValidOpportunityOwner({ athleteId: null, sessionId: OWNER_A.sessionId })).toBe(true);
    expect(
      isValidOpportunityOwner({ athleteId: OWNER_A.athleteId, sessionId: OWNER_A.sessionId }),
    ).toBe(true);
    expect(isValidOpportunityOwner({ athleteId: null, sessionId: null })).toBe(false);
    expect(isValidOpportunityOwner({ athleteId: "  ", sessionId: "" })).toBe(false);

    expect(normalizeOpportunityOwner({ athleteId: OWNER_A.athleteId, sessionId: null })).toEqual({
      athleteId: OWNER_A.athleteId,
      sessionId: null,
    });
    expect(normalizeOpportunityOwner({ athleteId: null, sessionId: OWNER_A.sessionId })).toEqual({
      athleteId: null,
      sessionId: OWNER_A.sessionId,
    });
    expect(
      normalizeOpportunityOwner({
        athleteId: OWNER_A.athleteId,
        sessionId: OWNER_A.sessionId,
      }),
    ).toEqual(OWNER_A);
    expect(() => normalizeOpportunityOwner({ athleteId: null, sessionId: null })).toThrow(
      OpportunityOwnershipError,
    );

    const store = createMemoryOpportunityMomentumStore();
    const athleteOnly = await store.addOpportunity(
      evidence("official_current_roster", { sessionId: null }),
    );
    expect(athleteOnly.athleteId).toBe(OWNER_A.athleteId);
    expect(athleteOnly.sessionId).toBeNull();

    const sessionOnly = await store.addMomentumEvent(
      event("athlete_contacted", { athleteId: null, sessionId: OWNER_A.sessionId }),
    );
    expect(sessionOnly.athleteId).toBeNull();
    expect(sessionOnly.sessionId).toBe(OWNER_A.sessionId);

    const both = await store.addOpportunity(evidence("official_questionnaire"));
    expect(both.athleteId).toBe(OWNER_A.athleteId);
    expect(both.sessionId).toBe(OWNER_A.sessionId);

    await expect(
      store.addOpportunity(evidence("roster_count", { athleteId: null, sessionId: null })),
    ).rejects.toBeInstanceOf(OpportunityOwnershipError);
    await expect(
      store.addMomentumEvent(event("no_response", { athleteId: null, sessionId: null })),
    ).rejects.toBeInstanceOf(OpportunityOwnershipError);
  });
});
