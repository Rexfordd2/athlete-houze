import { describe, expect, it } from "vitest";
import { buildFitMapAliasTarget, FITMAP_PATH, FITMAP_LEGACY_PATH } from "@/lib/athlete-houze/athlete-nav";
import type { FitMapEvaluationSnapshot } from "../engine/types";
import { buildFitMapCompareView } from "./build-compare";
import { buildFitMapHubView } from "./build-hub";
import { buildCampusLifestyleRows, CAMPUS_SAFETY_METHODOLOGY } from "./campus-lifestyle";
import {
  applyFamilyWorkspacePatch,
  buildFamilySummaryText,
  emptyFamilyWorkspace,
  redactFamilyWorkspaceForActor,
  visitChecklistComplete,
} from "./family-decision";
import {
  getFitMapSafeEventSnapshot,
  isFitMapSafeEvent,
  recordFitMapSafeEvent,
  resetFitMapSafeEventsForTests,
} from "./events";
import { FITMAP_COMPARE_PATH, FITMAP_PROGRAM_SECTIONS, isFitMapProgramSection } from "./paths";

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
      sourceIds: [],
      lastVerifiedDate: "",
      confidence: "medium",
      missingInformation: [],
      nextVerificationAction: "",
    },
  ],
};

describe("Recruiting FitMap experience helpers", () => {
  it("aliases legacy FitMap bookmarks to the production path", () => {
    expect(FITMAP_LEGACY_PATH).toBe("/dashboard/fitmap");
    expect(FITMAP_PATH).toBe("/dashboard/recruiting-fitmap");
    expect(buildFitMapAliasTarget({ session: "abc" })).toBe(
      "/dashboard/recruiting-fitmap?session=abc",
    );
    expect(buildFitMapAliasTarget({ program: "t1", session: "abc" })).toBe(
      "/dashboard/recruiting-fitmap/programs/t1?session=abc",
    );
  });

  it("builds a returning-user hub without streaks or winners", () => {
    const hub = buildFitMapHubView({
      sessionId: "22222222-2222-4222-8222-222222222222",
      decisions: [
        {
          id: "d1",
          sessionId: "s",
          targetId: "t1",
          organizationName: "Example State",
          organizationId: null,
          decision: "keep",
          explanation: "",
          sourceUrl: null,
          decidedByUserId: null,
          createdAt: "",
          updatedAt: "",
        },
      ],
      missingProof: [{ athleteId: "a", proofItem: "Public film", priority: "high", notes: "" }],
      staffChangeCount: 1,
    });
    expect(hub.nextAction.title.length).toBeGreaterThan(0);
    expect(hub.shortlistChanges[0]?.decision).toBe("keep");
    expect(hub.staffAlerts[0]?.title).toMatch(/may have changed/i);
    expect(hub.missingProof[0]?.detail).toBe("Public film");
    expect(JSON.stringify(hub)).not.toMatch(/streak|winner|time spent/i);
  });

  it("compares at most three programs and never names a winner", () => {
    const extra = { ...SNAPSHOT, targetId: "t2", organizationName: "Second" };
    const third = { ...SNAPSHOT, targetId: "t3", organizationName: "Third" };
    const view = buildFitMapCompareView([SNAPSHOT, extra, third], ["t1", "t2", "t3", "t4"]);
    expect(view.columns).toHaveLength(3);
    expect(view.truncated).toBe(true);
    expect(view.hasWinner).toBe(false);
  });

  it("never presents a stale aligned factor as current or aligned", () => {
    const staleSnapshot: FitMapEvaluationSnapshot = {
      ...SNAPSHOT,
      staleAt: "2026-08-02T00:00:00.000Z",
      factors: SNAPSHOT.factors.map((factor) => ({
        ...factor,
        explanation: "Public registry verification is current.",
      })),
    };
    const view = buildFitMapCompareView(
      [staleSnapshot],
      ["t1"],
      new Date("2026-09-03T00:00:00.000Z"),
    );
    const factor = view.columns[0]?.factors.travel_distance;
    expect(view.columns[0]?.stale).toBe(true);
    expect(factor?.status).toBe("unknown");
    expect(factor?.explanation).toMatch(/stale/i);
    expect(factor?.explanation).not.toMatch(/is current/i);
  });

  it("keeps campus safety unknown without a named source and includes methodology", () => {
    const rows = buildCampusLifestyleRows({ snapshot: SNAPSHOT });
    const safety = rows.find((row) => row.id === "campus_safety");
    expect(safety?.stored).toBe(false);
    expect(safety?.methodology).toBe(CAMPUS_SAFETY_METHODOLOGY);
    const travel = rows.find((row) => row.id === "distance_travel_burden");
    expect(travel?.stored).toBe(true);
  });

  it("redacts private family notes for the other party", () => {
    const workspace = emptyFamilyWorkspace("s", "t1");
    workspace.athletePrivateNotes = "athlete only";
    workspace.guardianPrivateNotes = "guardian only";
    workspace.sharedNotes = "shared";
    expect(redactFamilyWorkspaceForActor(workspace, "guardian").athletePrivateNotes).toBe("");
    expect(redactFamilyWorkspaceForActor(workspace, "athlete").guardianPrivateNotes).toBe("");
    expect(redactFamilyWorkspaceForActor(workspace, "guardian").sharedNotes).toBe("shared");
  });

  it("does not let an athlete overwrite guardian private notes", () => {
    const current = emptyFamilyWorkspace("s", "t1");
    current.guardianPrivateNotes = "keep";
    const next = applyFamilyWorkspacePatch(
      current,
      { guardianPrivateNotes: "steal", athletePriorities: "speed" },
      "athlete",
    );
    expect(next.guardianPrivateNotes).toBe("keep");
    expect(next.athletePriorities).toBe("speed");
  });

  it("builds a parent/coach-safe summary without private notes", () => {
    const workspace = emptyFamilyWorkspace("s", "t1");
    workspace.athletePrivateNotes = "secret";
    workspace.sharedNotes = "Ask about majors";
    const text = buildFamilySummaryText({
      organizationName: "Example State",
      workspace,
      actor: "guardian",
    });
    expect(text).toContain("Example State");
    expect(text).toContain("Ask about majors");
    expect(text).not.toContain("secret");
    expect(text).toMatch(/does not predict/i);
  });

  it("records privacy-safe FitMap events without payloads", () => {
    resetFitMapSafeEventsForTests();
    expect(isFitMapSafeEvent("program_viewed")).toBe(true);
    expect(isFitMapSafeEvent("athlete@school.edu")).toBe(false);
    recordFitMapSafeEvent("program_compared");
    const snap = getFitMapSafeEventSnapshot();
    expect(snap.program_compared).toBe(1);
    expect(JSON.stringify(snap)).not.toMatch(/@|http|school/i);
  });

  it("exposes the eight program sections and compare path", () => {
    expect(FITMAP_PROGRAM_SECTIONS).toHaveLength(8);
    expect(isFitMapProgramSection("family")).toBe(true);
    expect(FITMAP_COMPARE_PATH).toBe("/dashboard/recruiting-fitmap/compare");
    expect(visitChecklistComplete(emptyFamilyWorkspace("s", "t"))).toBe(false);
  });
});
