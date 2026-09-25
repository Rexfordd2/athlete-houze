import { describe, expect, it } from "vitest";
import { decideRecruitingNextAction } from "@/lib/recruiting-board/decide-recruiting-next-action";
import { decideNextStep } from "./decide-next-step";
import {
  START_HERE_STAGE_IDS,
  buildStartHereView,
  startHereAfterThis,
  startHereDoneWhen,
  startHereStageFor,
} from "./start-here";
import type { NextStepModel } from "./types";

function modelFor(input: Parameters<typeof decideRecruitingNextAction>[0]): NextStepModel {
  return decideNextStep({
    recruitingAction: decideRecruitingNextAction(input),
    sessionUnavailable: input.sessionUnavailable === true,
    sprint: null,
    autopilotActions: [],
    provenance: { kind: "unrecorded" },
    loadError: null,
  });
}

describe("Start Here reads the existing next step", () => {
  it("a brand-new athlete is on step one and sees Start here", () => {
    const model = modelFor({ sessionId: null });
    expect(model.step?.id).toBe("recruiting:incomplete_profile");

    const view = buildStartHereView({ model, hasBoardSession: false, savedActionCount: 0 });
    expect(view).not.toBeNull();
    expect(view!.firstRun).toBe(true);
    expect(view!.currentStage).toBe("athlete_graph");
    expect(view!.stages.map((stage) => stage.state)).toEqual([
      "current",
      "upcoming",
      "upcoming",
    ]);
  });

  it("exactly one stage is current for every stage", () => {
    for (const stage of START_HERE_STAGE_IDS) {
      const fixtureId =
        stage === "athlete_graph"
          ? "recruiting:board_not_built"
          : stage === "proof"
            ? "recruiting:proof_gap"
            : "autopilot:abc";
      const model: NextStepModel = {
        step: {
          id: fixtureId,
          tier: stage === "plan" ? "autopilot_due" : "recruiting_blocking",
          title: "t",
          reason: "r",
          href: "/dashboard",
          ctaLabel: "Go",
          estimatedEffort: null,
          blocking: false,
          dueAt: null,
          autopilotActionId: stage === "plan" ? "abc" : null,
        },
        awaiting: [],
        provenance: { kind: "unrecorded" },
        loadError: null,
      };
      const view = buildStartHereView({ model, hasBoardSession: true, savedActionCount: 1 });
      expect(view!.currentStage).toBe(stage);
      expect(view!.stages.filter((s) => s.state === "current")).toHaveLength(1);
      expect(view!.firstRun).toBe(false);
    }
  });

  it("a returning athlete with a board is not first-run", () => {
    const model = modelFor({ sessionId: "11111111-1111-4111-8111-111111111111", status: "pending" });
    expect(model.step?.id).toBe("recruiting:board_not_built");
    const view = buildStartHereView({ model, hasBoardSession: true, savedActionCount: 0 });
    expect(view!.firstRun).toBe(false);
    expect(view!.currentStage).toBe("athlete_graph");
  });

  it("never claims a stage for data that did not load", () => {
    const model = modelFor({ sessionId: "s", sessionUnavailable: true });
    expect(model.step?.tier).toBe("unavailable");
    expect(startHereStageFor(model.step)).toBeNull();
    expect(
      buildStartHereView({ model, hasBoardSession: true, savedActionCount: 0 }),
    ).toBeNull();
  });

  it("nothing outstanding means no path is drawn", () => {
    expect(startHereStageFor(null)).toBeNull();
  });

  it("does not change which step is chosen", () => {
    const model = modelFor({ sessionId: null });
    const before = JSON.stringify(model);
    buildStartHereView({ model, hasBoardSession: false, savedActionCount: 0 });
    expect(JSON.stringify(model)).toBe(before);
  });

  it("says what happens after the chosen step", () => {
    const first = modelFor({ sessionId: null }).step!;
    expect(startHereAfterThis(first, "athlete_graph")).toMatch(/builds your school board/);
    const building = modelFor({ sessionId: "s", status: "pending" }).step!;
    expect(startHereAfterThis(building, "athlete_graph")).toMatch(/^Step 2 starts/);
  });

  it("gives the first-time step a concrete Done when", () => {
    const model = modelFor({ sessionId: null });
    expect(startHereDoneWhen(model.step!)).toMatch(/^Your position, graduation year/);
  });
});
