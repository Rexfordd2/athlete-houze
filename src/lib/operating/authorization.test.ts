import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { operatingPlanHash } from "./planning";
import type { OperatingPlan } from "./types";

const plan: OperatingPlan = {
  summary: "Prepare a proposal only",
  steps: ["Review the objective before any external action"],
  proposedAction: "Prepare a proposal only",
  nextAction: "Wait for authorization",
};

describe("authorizeOperatingJob contract", () => {
  it("authorizes in one statement and does not execute or review", () => {
    const source = readFileSync(new URL("./authorization.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(source).not.toMatch(/\.transaction\s*\(/);
    expect(source).not.toMatch(/openai|AIProvider|fetch\s*\(/i);
    expect(source).toContain("expectedPlanHash");
    expect(source).toContain("authorized_actor AS MATERIALIZED");
    expect(source).toContain("active_consent AS MATERIALIZED");
    expect(source).toContain("FOR UPDATE");
    expect(source).toContain("state = 'authorized'");
    expect(source).toContain("authorization_plan_hash = h.recomputed_hash");
    expect(source).toContain("sha256");
    expect(source).not.toContain("approved_proposal_hash");
    expect(source).not.toContain("review_state");
    expect(source).not.toContain("locked_by");
    expect(source).not.toContain("'running'");
    expect(source).not.toContain("'awaiting_review'");
  });

  it("uses the same canonical field order as operatingPlanHash", () => {
    const source = readFileSync(new URL("./authorization.ts", import.meta.url), "utf8");
    const canonical = source.slice(
      source.indexOf("'{\"summary\":'"),
      source.indexOf("'UTF8'"),
    );
    expect(canonical.indexOf("summary")).toBeLessThan(canonical.indexOf("steps"));
    expect(canonical.indexOf("steps")).toBeLessThan(canonical.indexOf("proposedAction"));
    expect(canonical.indexOf("proposedAction")).toBeLessThan(canonical.indexOf("nextAction"));
    expect(operatingPlanHash(plan)).toHaveLength(64);
    expect(operatingPlanHash({ ...plan, proposedAction: "Different action" })).not.toBe(
      operatingPlanHash(plan),
    );
  });
});
