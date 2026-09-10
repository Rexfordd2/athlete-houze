import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { provenanceCopy } from "./plan-provenance";

function read(relative: string): string {
  return readFileSync(path.join(process.cwd(), relative), "utf8");
}

/**
 * R5: Home and Autopilot could name different next steps because each computed
 * its own. These assertions pin the structural property that makes them agree —
 * exactly one decision function, reached through one loader — since a rendered
 * comparison of two authenticated pages belongs in the e2e suite.
 */
describe("Home and Autopilot share one next-step decision (R5)", () => {
  const home = read("src/app/dashboard/page.tsx");
  const autopilot = read("src/app/dashboard/autopilot/page.tsx");

  it("loads the step from the shared loader on Home, Autopilot, and Intelligence", () => {
    expect(home).toMatch(/loadNextStep/);
    expect(autopilot).toMatch(/loadNextStep/);
    const intelligence = read("src/app/dashboard/intelligence/page.tsx");
    expect(intelligence).toMatch(/loadNextStep/);
  });

  it("bounds the owned-board read so Home cannot hang behind first-paint", () => {
    const loader = read("src/lib/next-step/load-next-step.ts");
    expect(loader).toMatch(/withDbTimeout/);
    expect(loader).toMatch(/getOwnedRecruitingBoardFirstPaint/);
  });

  it("leaves the recruiting decision to the loader on both surfaces", () => {
    // A second call site is a second opinion waiting to happen.
    expect(home).not.toMatch(/decideRecruitingNextAction/);
    expect(autopilot).not.toMatch(/decideRecruitingNextAction/);
  });

  it("renders the emphasized step through one component", () => {
    const overview = read("src/components/athlete-houze/AthleteOverviewHome.tsx");
    const workspace = read("src/components/dashboard/AutopilotWorkspace.tsx");
    expect(overview).toMatch(/NextStepCard/);
    expect(workspace).toMatch(/NextStepCard/);
    const intelligenceDash = read(
      "src/components/dashboard/IntelligenceDashboard.tsx",
    );
    expect(intelligenceDash).toMatch(/NextStepCard/);
    // Autopilot no longer takes the first row of its own queue.
    expect(workspace).not.toMatch(/openActions\[0\]/);
  });

  it("keeps the emphasized action out of the queue below it", () => {
    const workspace = read("src/components/dashboard/AutopilotWorkspace.tsx");
    expect(workspace).toMatch(/emphasizedActionId/);
    expect(workspace).toMatch(/actions={queuedActions}/);
  });

  it("gates the mutation control on write authority", () => {
    const card = read("src/components/next-step/NextStepCard.tsx");
    expect(card).toMatch(/action && canWrite/);
  });
});

describe("recommendation provenance is recorded, never inferred (R5)", () => {
  it("reads provenance from recorded runs rather than current config", () => {
    const provenance = read("src/lib/next-step/plan-provenance.ts");
    expect(provenance).toMatch(/agentRuns/);
    // Import, not prose: the comment explains why the config is unusable here.
    expect(provenance).not.toMatch(/from "@\/lib\/ai\/provider"/);

    const autopilot = read("src/app/dashboard/autopilot/page.tsx");
    expect(autopilot).not.toMatch(/from "@\/lib\/ai\/provider"/);
  });

  it("says nothing about provenance when nothing was recorded", () => {
    expect(provenanceCopy({ kind: "unrecorded" })).toBeNull();
  });

  it("names the recorded provider and model", () => {
    expect(
      provenanceCopy({
        kind: "ai_model",
        providerName: "anthropic",
        modelName: "claude-3",
      }),
    ).toContain("anthropic");
    expect(
      provenanceCopy({ kind: "deterministic_rules" }),
    ).toMatch(/no AI model/i);
  });
});
