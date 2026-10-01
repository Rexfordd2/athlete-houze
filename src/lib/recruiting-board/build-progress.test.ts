import { describe, expect, it } from "vitest";
import {
  ATHLETE_BUILD_STEPS,
  buildAthleteProgressSteps,
  getAthleteBuildProgressView,
  resolveActiveAthleteStep,
} from "./build-progress";

describe("build progress", () => {
  it("maps internal stages to athlete steps", () => {
    expect(resolveActiveAthleteStep("writing_csv", "running")).toBe(2);
    expect(resolveActiveAthleteStep("building_map", "running")).toBe(4);
    expect(resolveActiveAthleteStep("parsing_outputs", "running")).toBe(6);
    expect(resolveActiveAthleteStep("done", "completed")).toBe(7);
  });

  it("marks earlier steps complete while a later step is active", () => {
    const steps = buildAthleteProgressSteps(4, "running");
    expect(steps[0]?.status).toBe("complete");
    expect(steps[1]?.status).toBe("complete");
    expect(steps[2]?.status).toBe("complete");
    expect(steps[3]?.status).toBe("active");
    expect(steps[4]?.status).toBe("pending");
  });

  it("marks all steps complete when the job finishes", () => {
    const view = getAthleteBuildProgressView({ status: "completed", stage: "done" });
    expect(view.isDone).toBe(true);
    expect(view.steps.every((step) => step.status === "complete")).toBe(true);
    expect(view.statusText).toBe("Your board is ready!");
  });

  it("shows a friendly failure state without technical errors", () => {
    const view = getAthleteBuildProgressView({ status: "failed", stage: "building_map" });
    expect(view.isFailed).toBe(true);
    expect(view.statusText).toBe("We could not finish your board");
    expect(ATHLETE_BUILD_STEPS).toHaveLength(7);
  });
});
