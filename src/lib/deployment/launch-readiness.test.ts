import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluateLaunchReadiness } from "./launch-readiness";

describe("evaluateLaunchReadiness", () => {
  const ready = {
    dbConfigured: true,
    dbReachable: true,
    legalReady: true,
    privateOnboardingAllowed: true,
    authenticatedWorkflowReady: true,
    releaseSha: "a".repeat(40),
  };

  it("is ready only when database, legal, onboarding, workflow, and SHA all pass", () => {
    expect(evaluateLaunchReadiness(ready)).toEqual({
      launchReady: true,
      launchBlockers: [],
    });
  });

  it("does not treat liveness ok as launch-ready when the database is down", () => {
    const result = evaluateLaunchReadiness({ ...ready, dbReachable: false });
    expect(result.launchReady).toBe(false);
    expect(result.launchBlockers).toContain("db_unreachable");
  });
});

describe("production deploy workflow", () => {
  it("keeps an executable steps block and a main-only dispatch guard", () => {
    const source = readFileSync(
      path.join(process.cwd(), ".github/workflows/deploy-production.yml"),
      "utf8",
    );
    const workflow = parseGitHubActionsWorkflow(source);

    expect(workflow.triggers).toEqual(
      expect.arrayContaining(["push", "workflow_dispatch"]),
    );
    expect(workflow.pushBranches).toContain("main");
    expect(workflow.jobs.length).toBeGreaterThan(0);
    expect(
      workflow.jobs.some((job) => job.stepNames.length > 0),
      "at least one job must have executable steps",
    ).toBe(true);
    expect(workflow.stepNames).toContain("Guard production dispatch to main");
    expect(source).toContain("Production dispatch is only allowed from main");
    expect(source).toContain("health.dbReachable !== true");
    expect(source).toContain("health.launchReady !== true");
    expect(source).toContain("authenticatedWorkflowReady");
  });
});

/**
 * Minimal GitHub Actions workflow reader. Indentation-tolerant and
 * line-ending-agnostic so Windows checkouts cannot fail a real safety check.
 */
function parseGitHubActionsWorkflow(source: string): {
  triggers: string[];
  pushBranches: string[];
  jobs: Array<{ id: string; stepNames: string[] }>;
  stepNames: string[];
} {
  const lines = source.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const triggers: string[] = [];
  const pushBranches: string[] = [];
  const jobs: Array<{ id: string; stepNames: string[] }> = [];
  let section: "root" | "on" | "jobs" = "root";
  let currentJob: { id: string; stepNames: string[] } | null = null;
  let inPushBranches = false;
  let inSteps = false;
  let stepsIndent = 0;

  for (const raw of lines) {
    const indent = raw.match(/^ */)?.[0].length ?? 0;
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;

    if (indent === 0 && line === "on:") {
      section = "on";
      inPushBranches = false;
      inSteps = false;
      continue;
    }
    if (indent === 0 && line === "jobs:") {
      section = "jobs";
      currentJob = null;
      inSteps = false;
      continue;
    }
    if (indent === 0 && line.endsWith(":")) {
      section = "root";
      inSteps = false;
      continue;
    }

    if (section === "on") {
      if (indent === 2 && line.endsWith(":")) {
        const key = line.slice(0, -1);
        triggers.push(key);
        inPushBranches = key === "push";
        continue;
      }
      if (indent === 2 && !line.includes(":")) {
        triggers.push(line.replace(/,$/, ""));
        continue;
      }
      if (inPushBranches && /branches:/.test(line)) {
        const inline = line.match(/\[([^\]]+)\]/)?.[1];
        if (inline) {
          pushBranches.push(
            ...inline.split(",").map((part) => part.trim().replace(/['"]/g, "")),
          );
        }
      }
      if (inPushBranches && indent >= 6 && line.startsWith("-")) {
        pushBranches.push(line.replace(/^-+\s*/, "").replace(/['"]/g, ""));
      }
      continue;
    }

    if (section !== "jobs") continue;

    if (indent === 2 && line.endsWith(":") && !line.startsWith("-")) {
      currentJob = { id: line.slice(0, -1), stepNames: [] };
      jobs.push(currentJob);
      inSteps = false;
      continue;
    }
    if (!currentJob) continue;

    if (/^steps:\s*$/.test(line)) {
      inSteps = true;
      stepsIndent = indent;
      continue;
    }
    if (inSteps && indent <= stepsIndent && !line.startsWith("-")) {
      inSteps = false;
    }
    if (inSteps && indent > stepsIndent && line.startsWith("- name:")) {
      currentJob.stepNames.push(line.replace(/^- name:\s*/, "").trim());
    }
  }

  return {
    triggers,
    pushBranches,
    jobs,
    stepNames: jobs.flatMap((job) => job.stepNames),
  };
}
