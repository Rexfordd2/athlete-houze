import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ECOSYSTEM_STATUS_REGISTRY,
  getRecruitingFitMapStatus,
  SYSTEM_MODULES,
} from "@/lib/athlete-houze";
import { FEATURE_READINESS } from "@/lib/athlete-houze/readiness-labels";
import { ATHLETE_PRODUCT_NAV } from "@/lib/athlete-houze/athlete-nav";
import { ACTION_KEYS, buildActionDrafts } from "@/lib/autopilot/create-actions-from-plan";
import { autopilotPlanOutputSchema } from "@/lib/autopilot/schemas";
import { ECOSYSTEM_MODULES } from "@/lib/athlete-houze/ecosystem-data";
import { upsertFitMapDecisionForBoard } from "../persist-decision";
import {
  createMemoryFitMapDecisionStore,
  resetMemoryFitMapDecisionStoreForTests,
} from "../store-memory";
import type { RecruitingBoardSession, RecruitingTarget } from "@/lib/recruiting-board/types";
import {
  applyFitMapAutopilotOverlay,
  FITMAP_AUTOPILOT_ACTION_KEY,
} from "../experience/autopilot";
import { uniqueBoardProgramIds } from "../experience/board-programs";
import { buildFitMapCompareView } from "../experience/build-compare";
import {
  applyFamilyWorkspacePatch,
  buildFamilySummaryText,
  emptyFamilyWorkspace,
  redactFamilyWorkspaceForActor,
} from "../experience/family-decision";
import {
  createMemoryFitMapFamilyStore,
  resetMemoryFitMapFamilyStoreForTests,
} from "../experience/family-store-memory";
import {
  buildApprovedFitMapPassportEvidence,
  passportEvidenceHasPrivateData,
} from "../experience/passport-evidence";
import type { FitMapEvaluationSnapshot } from "../engine/types";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_SESSION = "22222222-2222-4222-8222-222222222222";

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "org-1-1",
    athleteId: "athlete-fitmap-release",
    organizationId: "org-1",
    organizationName: "North Plateau University",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Open the coaching staff directory.",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "Nearby FCS pathway",
    expansionTier: "nearby_fit",
    fitReason: "Strong fit in TX region",
    whyRecommended: "Matches listed FCS level near your region",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

function makeSession(targets: RecruitingTarget[], sessionId = SESSION_ID): RecruitingBoardSession {
  return {
    id: sessionId,
    package: { best25Targets: targets },
  } as RecruitingBoardSession;
}

const SNAPSHOT: FitMapEvaluationSnapshot = {
  contractVersion: "fitmap-eval-v1",
  generatedAt: "2026-08-01T00:00:00.000Z",
  staleAt: "2026-10-01T00:00:00.000Z",
  targetId: "t1",
  organizationName: "Example State",
  factors: [
    {
      dimension: "travel_distance",
      status: "aligned",
      explanation: "Program state TX matches a stored geography preference.",
      athletePreferenceUsed: "TX",
      sourceIds: ["src-1"],
      lastVerifiedDate: "",
      confidence: "medium",
      missingInformation: [],
      nextVerificationAction: "",
    },
  ],
};

const fixturePlan = autopilotPlanOutputSchema.parse({
  focus: "Recruiting outreach",
  trainingMission: {
    whatToTrain: "Release work",
    whyItMatters: "Separation",
    howToTrainIt: "Cone series",
    playStyleConnection: "Slot",
    expectedOutcome: "Better first step",
  },
  contentMission: {
    whatToCapture: "Film a release",
    cameraAngle: "Side",
    hook: "Watch the fix",
    caption: "Rep",
    repurposeUses: ["Reel"],
  },
  recruitingMission: {
    schoolFitReason: "Scheme overlap",
    messageDraft: "Coach — film attached",
    followUpDate: "2026-09-10",
  },
  opportunityMission: {
    currentUnlockCondition: "Need film",
    sponsorOrAlumniFit: "None",
    nextStep: "Capture film",
  },
  parentSummary: "Review the weekly plan",
  generatedAt: "2026-09-01T00:00:00.000Z",
  confidenceScore: 0.5,
  humanReviewRequired: true,
  approvalStatus: "needs_review",
});

describe("Recruiting FitMap release registry", () => {
  it("lists Recruiting FitMap as Guided or Beta in the central registry", () => {
    const entry = getRecruitingFitMapStatus();
    expect(entry.name).toBe("Recruiting FitMap");
    expect(entry.aliases).toContain("FitMap");
    expect(["guided", "beta"]).toContain(entry.status);
    expect(entry.readiness).toBe("guided-demo");
    expect(entry.surfaceStatus).toBe("live_beta");
    expect(entry.href).toBe("/dashboard/recruiting-fitmap");
    expect(ECOSYSTEM_STATUS_REGISTRY.some((row) => row.id === "fitmap")).toBe(true);
    expect(FEATURE_READINESS.fitmap).toBe("guided-demo");
    expect(SYSTEM_MODULES.find((row) => row.id === "fitmap")?.name).toBe("Recruiting FitMap");
    expect(ECOSYSTEM_MODULES.find((row) => row.id === "fitmap")?.name).toBe("Recruiting FitMap");
    expect(ATHLETE_PRODUCT_NAV.find((row) => row.id === "fitmap")?.label).toBe(
      "Recruiting FitMap",
    );
  });

  it("does not present Recruiting FitMap as a live prediction workflow", () => {
    const fitmapModule = ECOSYSTEM_MODULES.find((row) => row.id === "fitmap");
    expect(fitmapModule?.description).toMatch(/planning aid/i);
    expect(fitmapModule?.description).toMatch(/not a live prediction/i);
    expect(fitmapModule?.description).not.toMatch(/predicts offers|guaranteed fit/i);
  });
});

describe("Recruiting FitMap Autopilot connection", () => {
  it("overlays a draft-only FitMap next action and never auto-contacts", () => {
    const plan = applyFitMapAutopilotOverlay(fixturePlan);
    expect(plan.fitMapAction?.actionKey).toBe(FITMAP_AUTOPILOT_ACTION_KEY);
    expect(plan.fitMapAction?.draftOnly).toBe(true);
    expect(plan.fitMapAction?.autoContact).toBe(false);
    expect(plan.fitMapAction?.destinationRoute).toMatch(/recruiting-fitmap|recruiting-board/);
    expect(plan.recruitingMission.schoolFitReason).toMatch(/Recruiting FitMap|Open/);
    expect(plan.recruitingMission.messageDraft).toBe("Coach — film attached");

    const drafts = buildActionDrafts(plan);
    const fitMap = drafts.find((draft) => draft.actionKey === ACTION_KEYS.fitmap);
    expect(fitMap).toBeDefined();
    expect(fitMap?.instructions).toMatch(/Do not send email or SMS/i);
    expect(JSON.stringify(fitMap)).not.toMatch(/automatic email|send now/i);
  });
});

describe("Recruiting FitMap Passport evidence", () => {
  it("includes only approved, share-safe evidence", () => {
    const cards = buildApprovedFitMapPassportEvidence({
      facts: [
        {
          reviewStatus: "approved",
          factKind: "cost",
          organizationName: "Example State",
          organizationId: "org-1",
          sourceUrl: "https://example.edu/cost",
        },
        {
          reviewStatus: "pending",
          factKind: "safety",
          organizationName: "Should Not Appear",
          organizationId: "org-hidden",
          sourceUrl: "https://example.edu/safety",
        },
        {
          reviewStatus: "approved",
          factKind: "cost",
          organizationName: "Leak athlete@school.edu",
          organizationId: "org-pii",
          sourceUrl: "https://example.edu/cost",
        },
      ],
      snapshots: [SNAPSHOT],
      decisions: [
        {
          id: "d1",
          sessionId: SESSION_ID,
          targetId: "t1",
          organizationName: "Example State",
          organizationId: "org-1",
          decision: "keep",
          explanation: "Worth a visit",
          sourceUrl: "https://example.edu/football",
          decidedByUserId: "user-1",
          createdAt: "",
          updatedAt: "",
        },
      ],
    });
    expect(cards.some((card) => card.organizationName === "Example State")).toBe(true);
    expect(cards.some((card) => card.summary.includes("Should Not Appear"))).toBe(false);
    expect(cards.every((card) => card.sourceId === null)).toBe(true);
    expect(cards.every((card) => !passportEvidenceHasPrivateData(card))).toBe(true);
    expect(JSON.stringify(cards)).not.toMatch(/athlete@|sessionId|user-1|guardianPrivate/i);
  });
});

describe("Recruiting FitMap board linking", () => {
  it("does not duplicate schools that share an organizationId", () => {
    const result = uniqueBoardProgramIds(
      ["t1", "t2", "t3"],
      [
        { targetId: "t1", organizationId: "org-a", organizationName: "Same U" },
        { targetId: "t2", organizationId: "org-a", organizationName: "Same U" },
        { targetId: "t3", organizationId: "org-b", organizationName: "Other U" },
      ],
      3,
    );
    expect(result.ids).toEqual(["t1", "t3"]);
    expect(result.droppedDuplicateIds).toEqual(["t2"]);
  });

  it("compares at most three unique schools and never names a winner", () => {
    const extra = { ...SNAPSHOT, targetId: "t2", organizationName: "Second" };
    const third = { ...SNAPSHOT, targetId: "t3", organizationName: "Third" };
    const view = buildFitMapCompareView(
      [SNAPSHOT, extra, third],
      ["t1", "t2", "t3"],
      new Date(),
      [
        { targetId: "t1", organizationId: "org-1", organizationName: "Example State" },
        { targetId: "t2", organizationId: "org-2", organizationName: "Second" },
        { targetId: "t3", organizationId: "org-3", organizationName: "Third" },
      ],
    );
    expect(view.columns).toHaveLength(3);
    expect(view.hasWinner).toBe(false);
  });
});

describe("Recruiting FitMap persistence and ownership", () => {
  beforeEach(() => {
    resetMemoryFitMapDecisionStoreForTests();
    resetMemoryFitMapFamilyStoreForTests();
  });

  it("persists shortlist labels per owned session and isolates another session", async () => {
    const store = createMemoryFitMapDecisionStore();
    const target = makeTarget();
    await upsertFitMapDecisionForBoard({
      store,
      session: makeSession([target], SESSION_ID),
      targetId: target.id,
      decision: "keep",
    });
    await upsertFitMapDecisionForBoard({
      store,
      session: makeSession([target], OTHER_SESSION),
      targetId: target.id,
      decision: "drop",
    });
    expect((await store.listBySession(SESSION_ID))[0]?.decision).toBe("keep");
    expect((await store.listBySession(OTHER_SESSION))[0]?.decision).toBe("drop");
  });

  it("refuses a shortlist write for a school that is not on the board", async () => {
    const store = createMemoryFitMapDecisionStore();
    await expect(
      upsertFitMapDecisionForBoard({
        store,
        session: makeSession([makeTarget()]),
        targetId: "missing",
        decision: "keep",
      }),
    ).rejects.toThrow(/not on this Recruiting Board/i);
  });

  it("persists a family workspace and redacts private notes by actor", async () => {
    const store = createMemoryFitMapFamilyStore();
    const current = emptyFamilyWorkspace(SESSION_ID, "t1");
    current.sharedNotes = "Ask about majors";
    current.athletePrivateNotes = "athlete only";
    current.guardianPrivateNotes = "guardian only";
    await store.upsert(current);
    const loaded = await store.get(SESSION_ID, "t1");
    expect(loaded?.sharedNotes).toBe("Ask about majors");
    expect(redactFamilyWorkspaceForActor(loaded!, "athlete").guardianPrivateNotes).toBe("");
    expect(redactFamilyWorkspaceForActor(loaded!, "guardian").athletePrivateNotes).toBe("");
    const stolen = applyFamilyWorkspacePatch(
      loaded!,
      { guardianPrivateNotes: "steal" },
      "athlete",
    );
    expect(stolen.guardianPrivateNotes).toBe("guardian only");
  });

  it("builds a printable family summary without private notes or internal ids", () => {
    const workspace = emptyFamilyWorkspace(SESSION_ID, "internal-target");
    workspace.sharedNotes = "Visit in October";
    workspace.athletePrivateNotes = "secret film note";
    workspace.summaryCreatedAt = "2026-09-01T00:00:00.000Z";
    const text = buildFamilySummaryText({
      organizationName: "Example State",
      workspace,
      actor: "guardian",
    });
    expect(text).toContain("Family summary");
    expect(text).toContain("Visit in October");
    expect(text).not.toContain("secret film note");
    expect(text).not.toContain(SESSION_ID);
    expect(text).not.toContain("internal-target");
    expect(text).toMatch(/does not predict/i);
  });
});

describe("Recruiting FitMap safety contracts", () => {
  it("keeps owned FitMap APIs behind requireApiOwnedSession", () => {
    const root = process.cwd();
    const owned = [
      "src/app/api/recruiting-board/[sessionId]/fitmap/route.ts",
      "src/app/api/recruiting-board/[sessionId]/fitmap/family/route.ts",
      "src/app/api/recruiting-board/[sessionId]/fitmap/events/route.ts",
      "src/app/api/recruiting-board/[sessionId]/fitmap/evaluations/route.ts",
    ];
    for (const relative of owned) {
      const source = readFileSync(path.join(root, relative), "utf8");
      expect(source).toContain("requireApiOwnedSession");
      expect(source).not.toMatch(/ENABLE_AUTO_EMAIL|sendSms|nodemailer/);
    }
  });

  it("does not bypass guardian-consent or minor-signup gates", () => {
    const family = readFileSync(
      path.join(process.cwd(), "src/app/api/recruiting-board/[sessionId]/fitmap/family/route.ts"),
      "utf8",
    );
    expect(family).toContain("requireApiOwnedSession");
    expect(family).toMatch(/guardian/);
    const engine = readFileSync(
      path.join(process.cwd(), "src/lib/fitmap/engine/factor.ts"),
      "utf8",
    );
    expect(engine).toContain("preferencesUsable");
  });
});
