import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  buildFootballGamePlan,
  canSaveFootballBoard,
  coerceSafeRecruitingTarget,
  diagnoseRecruitingStage,
  FOOTBALL_PUBLIC_PREVIEW_LIMIT,
  listFootballAnalyticsEvents,
  clearFootballAnalyticsEvents,
  trackFootballEvent,
} from "@/lib/football-lead-magnet";

const baseTarget = {
  id: "org-1-1",
  athleteId: "a1",
  organizationId: "org-1",
  organizationName: "State Technical University",
  opportunityLevel: "college_d2",
  bestContactPathType: "staff_directory",
  bestContactUrl: "https://example.edu/football/staff",
  verificationStatus: "verified",
  contactPriority: "primary",
  recheckAfter: "",
  nextAction: "Open staff directory and confirm coaches.",
  warnings: "",
  missingProof: "",
  targetTier: "best_25",
  targetRank: 1,
  pathwayType: "tackle",
  isFallback: false,
  whyThisTarget: "Nearby D2 program matching position filters.",
  expansionTier: "nearby_fit",
  fitReason: "nearby TX",
  whyRecommended: "Matches level and region filters.",
  riskWarning: "",
  reviewFlags: [] as Array<"fallback_only" | "stale" | "needs_manual_review">,
};

describe("football lead magnet game plan", () => {
  it("builds a real preview with stage, proof, actions, and readiness", () => {
    const plan = buildFootballGamePlan({
      sessionId: "sess-1",
      status: "completed",
      stage: "done",
      targets: [baseTarget, { ...baseTarget, id: "org-2-2", organizationName: "River College", organizationId: "org-2", targetRank: 2 }],
      verifications: [{ targetId: "org-1-1", verifiedAt: "2026-07-01T00:00:00.000Z" }],
      missingProof: [{ proofItem: "Public film link", priority: "high", notes: "Add highlights." }],
      intake: {
        currentLevel: "high_school",
        gradYear: String(new Date().getUTCFullYear() + 1),
        urgency: "medium",
        filmLinkOptional: "https://hudl.com/example",
        profileLinkOptional: "",
        desiredLevels: ["college_d2"],
        footballType: "tackle",
      },
    });

    expect(plan.mode).toBe("preview");
    expect(plan.youthPath).toBe(true);
    expect(plan.targetPreview.length).toBeGreaterThan(0);
    expect(plan.targetPreview.length).toBeLessThanOrEqual(FOOTBALL_PUBLIC_PREVIEW_LIMIT);
    expect(plan.strongestProof?.present).toBe(true);
    expect(plan.proofGaps.length).toBeGreaterThan(0);
    expect(plan.immediateActions).toHaveLength(3);
    expect(plan.recruitingStage.stageId).toBeTruthy();
    expect(["Ready to Contact", "Contact Carefully", "Build First"]).toContain(
      plan.readiness,
    );
    expect(plan.improvementHints.length).toBeGreaterThan(0);
    expect(plan.targetPreview[0]?.organization).toBe("State Technical University");
    // Never expose raw contact URL on public cards
    expect(JSON.stringify(plan.targetPreview)).not.toContain("bestContactUrl");
    expect(JSON.stringify(plan)).not.toMatch(/mailto:|parent_phone|@/);
  });

  it("shows honest empty state without fictional schools", () => {
    const plan = buildFootballGamePlan({
      sessionId: "sess-empty",
      status: "completed",
      stage: "done",
      targets: [],
      intake: {
        currentLevel: "high_school",
        gradYear: String(new Date().getUTCFullYear() + 2),
        urgency: "low",
      },
    });

    expect(plan.mode).toBe("empty");
    expect(plan.targetPreview).toEqual([]);
    expect(plan.readiness).toBe("Build First");
    expect(plan.emptyStateMessage).toMatch(/will not invent schools/i);
  });

  it("handles engine failure without inventing targets", () => {
    const plan = buildFootballGamePlan({
      sessionId: "sess-fail",
      status: "failed",
      stage: "building_package",
      targets: [baseTarget],
      publicError: "Engine timed out.",
      intake: { currentLevel: "college", gradYear: "2024", urgency: "high" },
    });

    expect(plan.mode).toBe("engine_failed");
    expect(plan.targetPreview).toEqual([]);
    expect(plan.engineError).toMatch(/timed out/i);
    expect(plan.readiness).toBe("Build First");
  });

  it("rejects do-not-use and unsafe URL targets from preview", () => {
    expect(
      coerceSafeRecruitingTarget({
        ...baseTarget,
        contactPriority: "do_not_use",
      }),
    ).toBeNull();

    expect(
      coerceSafeRecruitingTarget({
        ...baseTarget,
        bestContactUrl: "mailto:coach@example.edu",
      }),
    ).toBeNull();

    expect(
      coerceSafeRecruitingTarget({
        ...baseTarget,
        organizationName: "",
      }),
    ).toBeNull();
  });

  it("limits preview size even when many targets exist", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      ...baseTarget,
      id: `org-${i}-${i}`,
      organizationId: `org-${i}`,
      organizationName: `School ${i}`,
      targetRank: i + 1,
    }));
    const plan = buildFootballGamePlan({
      sessionId: "sess-limit",
      status: "completed",
      stage: "done",
      targets: many,
      intake: {
        currentLevel: "college",
        gradYear: "2025",
        urgency: "medium",
        filmLinkOptional: "https://youtube.com/watch?v=abc",
      },
    });
    expect(plan.targetPreview).toHaveLength(FOOTBALL_PUBLIC_PREVIEW_LIMIT);
    expect(plan.totalSafeTargetsKnown).toBe(10);
  });

  it("diagnoses urgent build when high urgency and no targets", () => {
    const stage = diagnoseRecruitingStage(
      { urgency: "high", currentLevel: "high_school", gradYear: "2027" },
      0,
    );
    expect(stage.stageId).toBe("urgent_build");
  });
});

describe("football save consent gates", () => {
  it("requires unlock acknowledgment", () => {
    const gate = canSaveFootballBoard({
      unlockAcknowledged: false,
      youthPath: false,
      guardianAcknowledged: false,
      ageGate: "thirteen_plus",
    });
    expect(gate.ok).toBe(false);
  });

  it("requires guardian path for youth", () => {
    const gate = canSaveFootballBoard({
      unlockAcknowledged: true,
      youthPath: true,
      guardianAcknowledged: false,
      ageGate: "thirteen_plus",
    });
    expect(gate.ok).toBe(false);
  });

  it("blocks under-13 self-attestation", () => {
    const gate = canSaveFootballBoard({
      unlockAcknowledged: true,
      youthPath: true,
      guardianAcknowledged: true,
      ageGate: "under_thirteen",
    });
    expect(gate.ok).toBe(false);
  });

  it("allows adult save with unlock consent and age gate", () => {
    const gate = canSaveFootballBoard({
      unlockAcknowledged: true,
      youthPath: false,
      guardianAcknowledged: false,
      ageGate: "thirteen_plus",
    });
    expect(gate.ok).toBe(true);
  });
});

describe("football analytics", () => {
  beforeEach(() => {
    clearFootballAnalyticsEvents();
  });

  afterEach(() => {
    clearFootballAnalyticsEvents();
  });

  it("stores privacy-conscious payloads without PII fields", () => {
    const payload = trackFootballEvent("result_viewed", {
      readiness: "Contact Carefully",
      stageId: "shortlist_ready",
      mode: "preview",
      previewCount: 2,
      youthPath: true,
      moduleId: "recruiting_proof",
    });

    expect(payload.event).toBe("result_viewed");
    expect(payload.at).toBeTruthy();
    expect(payload).not.toHaveProperty("email");
    expect(payload).not.toHaveProperty("athleteName");
    expect(JSON.stringify(payload)).not.toMatch(/@|phone|http/i);

    const listed = listFootballAnalyticsEvents();
    expect(listed.some((e) => e.event === "result_viewed")).toBe(true);
  });

  it("scrubs unsafe module ids that look like URLs or emails", () => {
    const payload = trackFootballEvent("progressive_module_opened", {
      moduleId: "https://evil.example/track?email=a@b.com",
    });
    expect(payload.moduleId).toBeUndefined();
  });
});
