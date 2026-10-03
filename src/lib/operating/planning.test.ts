import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OperatingPlanningError, prepareOperatingPlan } from "./planning";

const plan = {
  summary: "Prepare a proposal only",
  steps: ["Review the objective before any external action"],
  proposedAction: "Prepare a proposal only",
  nextAction: "Wait for authorization",
};

describe("operating plan contract", () => {
  it("uses one statement per transition and does not call a provider", () => {
    const source = readFileSync(new URL("./planning.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(source).not.toMatch(/\.transaction\s*\(/);
    expect(source).not.toMatch(/openai|AIProvider|fetch\s*\(/i);
    expect(source).toContain("authorized_actor AS MATERIALIZED");
    expect(source).toContain("active_consent AS MATERIALIZED");
    expect(source).toContain("FOR UPDATE");
    expect(source).toContain("state = 'planning'");
    expect(source).toContain("state = 'awaiting_authorization'");
    expect(source).not.toContain("authorization_plan_hash");
    expect(source).not.toContain("approved_proposal_hash");
  });

  it("rejects a proposal that does not match the schema", () => {
    const secret = "sk-test-schema-secret";
    const cases = [
      { ...plan, summary: "" },
      { ...plan, summary: "x".repeat(501) },
      { ...plan, steps: [] },
      { ...plan, steps: Array.from({ length: 9 }, () => "step") },
      { ...plan, steps: ["x".repeat(201)] },
      { ...plan, proposedAction: "" },
      { ...plan, proposedAction: "x".repeat(501) },
      { ...plan, nextAction: "x".repeat(301) },
      { ...plan, steps: [secret], summary: "" },
    ];
    for (const candidate of cases) {
      const error = (() => {
        try {
          prepareOperatingPlan(candidate);
          return null;
        } catch (caught) {
          return caught;
        }
      })();
      expect(error).toBeInstanceOf(OperatingPlanningError);
      expect(error).toMatchObject({ code: "invalid_proposal" });
      if (error instanceof Error) expect(error.message).not.toContain(secret);
    }
  });

  it("normalizes whitespace and drops fields that are not part of the plan", () => {
    const prepared = prepareOperatingPlan({
      nextAction: "  Wait for authorization  ",
      proposedAction: "  Prepare a proposal only  ",
      steps: ["  Review the objective before any external action  "],
      summary: "  Prepare a proposal only  ",
      reasoning: "hidden chain of thought",
      rawProviderResponse: "raw body",
    });
    expect(prepared.plan).toEqual(plan);
    expect(JSON.stringify(prepared.plan)).not.toContain("hidden");
    expect(JSON.stringify(prepared.plan)).not.toContain("raw body");
  });

  it("hashes the sanitized plan and ignores object key order", () => {
    const first = prepareOperatingPlan(plan);
    const reordered = prepareOperatingPlan({
      nextAction: plan.nextAction,
      proposedAction: plan.proposedAction,
      steps: [...plan.steps],
      summary: plan.summary,
    });
    expect(reordered.planHash).toBe(first.planHash);
    expect(reordered.planHash).toHaveLength(64);

    expect(prepareOperatingPlan({ ...plan, summary: "Different summary" }).planHash).not.toBe(
      first.planHash,
    );
    expect(prepareOperatingPlan({ ...plan, steps: ["A different step"] }).planHash).not.toBe(
      first.planHash,
    );
    expect(prepareOperatingPlan({ ...plan, proposedAction: "Different action" }).planHash).not.toBe(
      first.planHash,
    );
    expect(prepareOperatingPlan({ ...plan, nextAction: "Different next" }).planHash).not.toBe(
      first.planHash,
    );
    expect(prepareOperatingPlan({ ...plan, nextAction: null }).planHash).not.toBe(first.planHash);
  });

  it("redacts credential-like proposal text before hashing", () => {
    const secret = "sk-test-plan-secret-value";
    const prepared = prepareOperatingPlan({
      summary: `Note ${secret}`,
      steps: ["Review"],
      proposedAction: "Prepare only",
      nextAction: null,
    });
    expect(prepared.plan.summary).toBe("Note [redacted]");
    expect(JSON.stringify(prepared)).not.toContain(secret);
    const equivalent = prepareOperatingPlan({
      summary: "Note [redacted]",
      steps: ["Review"],
      proposedAction: "Prepare only",
      nextAction: null,
    });
    expect(equivalent.planHash).toBe(prepared.planHash);
  });
});
