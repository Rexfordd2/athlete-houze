import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { derivePositionOpportunity, type PositionOpportunityEvidence } from "./derive";
import { deriveRecruitingMomentum, type RecruitingMomentumEvent } from "../momentum/derive";
import {
  createMemoryOpportunityMomentumStore,
  resetMemoryOpportunityMomentumStoreForTests,
} from "./store-memory";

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
    expect(sql).toContain("recruiting_position_opportunity_evidence");
    expect(sql).toContain("recruiting_momentum_events");
    expect(sql).not.toContain("momentum_level");
    expect(sql).not.toContain("DROP TABLE");
    expect(sql).toMatch(/Do not run on production without review/);
  });
});
