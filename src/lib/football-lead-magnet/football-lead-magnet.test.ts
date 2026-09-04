import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  buildFootballGamePlan,
  canSaveFootballBoard,
  coerceSafeRecruitingTarget,
  diagnoseRecruitingStage,
  FOOTBALL_PUBLIC_PREVIEW_LIMIT,
  FOOTBALL_PUBLIC_TARGET_SCAN_LIMIT,
  FOOTBALL_PUBLIC_GAME_PLAN_MAX_BYTES,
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
        statesRegions: ["TX", "CA"],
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
    expect(plan.directoryPreferences).toEqual({
      states: ["TX", "CA"],
      desiredLevels: ["college_d2"],
      footballType: "tackle",
    });
    // Never expose raw contact URL on public cards
    expect(JSON.stringify(plan.targetPreview)).not.toContain("bestContactUrl");
    expect(JSON.stringify(plan)).not.toMatch(/mailto:|parent_phone|@/);
  });

  it("keeps authenticated public ownership separate from private legal setup", () => {
    const plan = buildFootballGamePlan({
      sessionId: "sess-account-linked",
      status: "completed",
      stage: "done",
      targets: [{ ...baseTarget, verificationStatus: "verified_current", reviewFlags: ["stale"] }],
      intake: { currentLevel: "high_school", gradYear: "2027", urgency: "medium" },
      privateSavingEnabled: false,
      accountLinked: true,
    });

    expect(plan.accountLinked).toBe(true);
    expect(plan.saveUnlocks).toEqual([]);
    expect(plan.improvementHints.join(" ")).toMatch(/saved to your account/i);
    expect(plan.improvementHints.join(" ")).toMatch(/Passport.*locked/i);
    expect(plan.targetPreview[0]?.verification).toBe("Needs recheck");
    expect(plan.targetPreview[0]?.verification).not.toMatch(/verified_current/i);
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

  it("rejects do-not-use targets and keeps schools whose source URL lacks a scheme", () => {
    expect(
      coerceSafeRecruitingTarget({
        ...baseTarget,
        contactPriority: "do_not_use",
      }),
    ).toBeNull();

    const hostOnly = coerceSafeRecruitingTarget({
      ...baseTarget,
      bestContactUrl: "www.gatech.edu/",
    });
    expect(hostOnly?.organizationName).toBe(baseTarget.organizationName);
    expect(hostOnly?.bestContactUrl).toBe("https://www.gatech.edu/");

    const mailto = coerceSafeRecruitingTarget({
      ...baseTarget,
      bestContactUrl: "mailto:coach@example.edu",
    });
    expect(mailto?.organizationName).toBe(baseTarget.organizationName);
    expect(mailto?.bestContactUrl).toBe("");

    expect(
      coerceSafeRecruitingTarget({
        ...baseTarget,
        organizationName: "",
      }),
    ).toBeNull();
  });

  it("keeps all 25 matcher programs when some official websites omit https", () => {
    const many = Array.from({ length: 25 }, (_, i) => ({
      ...baseTarget,
      id: `org-${i}`,
      organizationId: `org-${i}`,
      organizationName: `School ${i}`,
      targetRank: i + 1,
      bestContactUrl: i < 4 ? `www.school${i}.edu/` : `https://school${i}.edu/football`,
    }));
    const plan = buildFootballGamePlan({
      sessionId: "sess-host-only-urls",
      status: "completed",
      stage: "done",
      targets: many,
      intake: {
        currentLevel: "high_school",
        gradYear: "2027",
        urgency: "medium",
      },
    });
    expect(plan.inspectableTargets).toHaveLength(25);
    expect(plan.totalSafeTargetsKnown).toBe(25);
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
    expect(plan.inspectableTargets).toHaveLength(10);
    expect(plan.totalSafeTargetsKnown).toBe(10);
  });

  it("does not require a full Best 25 to render the initial result", () => {
    const plan = buildFootballGamePlan({
      sessionId: "sess-partial",
      status: "completed",
      stage: "done",
      targets: [baseTarget],
      intake: {
        currentLevel: "college",
        gradYear: "2024",
        urgency: "medium",
        filmLinkOptional: "https://hudl.com/x",
      },
    });
    expect(plan.mode).toBe("preview");
    expect(plan.targetPreview).toHaveLength(1);
    expect(plan.immediateActions).toHaveLength(3);
    expect(plan.totalSafeTargetsKnown).toBeLessThan(25);
  });

  it("caps target scanning so oversized boards do not grow initial-route CPU", () => {
    const huge = Array.from({ length: 400 }, (_, i) => ({
      ...baseTarget,
      id: `org-${i}`,
      organizationId: `org-${i}`,
      organizationName: `School ${i}`,
      targetRank: i + 1,
    }));
    const t0 = performance.now();
    const planSmall = buildFootballGamePlan({
      sessionId: "sess-small-scan",
      status: "completed",
      stage: "done",
      targets: huge.slice(0, 5),
      intake: { currentLevel: "college", gradYear: "2024", urgency: "low" },
    });
    const smallMs = performance.now() - t0;

    const t1 = performance.now();
    const planHuge = buildFootballGamePlan({
      sessionId: "sess-huge-scan",
      status: "completed",
      stage: "done",
      targets: huge,
      intake: { currentLevel: "college", gradYear: "2024", urgency: "low" },
    });
    const hugeMs = performance.now() - t1;

    expect(planHuge.targetPreview.length).toBeLessThanOrEqual(
      FOOTBALL_PUBLIC_PREVIEW_LIMIT,
    );
    expect(planHuge.totalSafeTargetsKnown).toBeLessThanOrEqual(
      FOOTBALL_PUBLIC_TARGET_SCAN_LIMIT,
    );
    expect(planSmall.immediateActions).toHaveLength(3);
    expect(planHuge.immediateActions).toHaveLength(3);
    // Oversized input must not cause multi-fold CPU growth vs a tiny board.
    expect(hugeMs).toBeLessThan(Math.max(25, smallMs * 8 + 5));
  });

  it("keeps the public payload under the documented byte budget", () => {
    const many = Array.from({ length: 25 }, (_, i) => ({
      ...baseTarget,
      id: `org-${i}`,
      organizationId: `org-${i}`,
      organizationName: `Public Safe School ${i}`,
      targetRank: i + 1,
      whyRecommended: "Matches filters.",
      fitReason: "region",
    }));
    const plan = buildFootballGamePlan({
      sessionId: "sess-bytes",
      status: "failed",
      stage: "queued",
      targets: many,
      publicError: "Engine unavailable.",
      intake: {
        currentLevel: "high_school",
        gradYear: "2027",
        urgency: "medium",
      },
    });
    const bytes = new TextEncoder().encode(JSON.stringify(plan)).length;
    expect(plan.immediateActions.length).toBeLessThanOrEqual(3);
    expect(plan.targetPreview).toEqual([]);
    expect(bytes).toBeLessThanOrEqual(FOOTBALL_PUBLIC_GAME_PLAN_MAX_BYTES);
  });

  it("preserves intake context and Save Board unlocks after engine failure", () => {
    const plan = buildFootballGamePlan({
      sessionId: "sess-degraded",
      status: "failed",
      stage: "queued",
      targets: [],
      publicError: "Recruiting builds are not configured yet.",
      intake: {
        currentLevel: "high_school",
        gradYear: "2026",
        urgency: "medium",
        desiredLevels: ["college_d2"],
      },
    });
    expect(plan.mode).toBe("engine_failed");
    expect(plan.emptyStateMessage).toMatch(/intake is preserved|try again|save/i);
    expect(plan.saveUnlocks.length).toBeGreaterThan(0);
    expect(plan.targetPreview).toEqual([]);
    expect(JSON.stringify(plan)).not.toMatch(/Fictional|Demo State University|guaranteed scholarship/i);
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
