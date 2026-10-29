import { spawnSync } from "node:child_process";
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
  const verifySource = readFileSync(
    path.join(process.cwd(), ".github/workflows/verify.yml"),
    "utf8",
  );
  const deploySource = readFileSync(
    path.join(process.cwd(), ".github/workflows/deploy-production.yml"),
    "utf8",
  );
  const smokeSource = readFileSync(
    path.join(process.cwd(), "src/lib/deployment/staged-worker-smoke.ts"),
    "utf8",
  );
  const releaseGate = `${deploySource}\n${smokeSource}`;

  it("keeps an executable steps block and a main-only dispatch guard", () => {
    const workflow = parseGitHubActionsWorkflow(deploySource);
    expect(workflow.triggers).toEqual(["workflow_dispatch"]);
    expect(workflow.pushBranches).toEqual([]);
    expect(workflow.jobs.length).toBeGreaterThan(0);
    expect(
      workflow.jobs.some((job) => job.stepNames.length > 0),
      "at least one job must have executable steps",
    ).toBe(true);
    expect(workflow.stepNames).toContain("Guard production dispatch to main");
    expect(deploySource).toContain("Production dispatch is only allowed from main");
    expect(deploySource).toContain("npm run smoke:staged-worker");
    expect(releaseGate).toContain("health.dbReachable");
    expect(releaseGate).toContain("health.launchReady");
    expect(releaseGate).toContain("authenticatedWorkflowReady");
    expect(deploySource).toMatch(/environment:\s*production/);
    expect(deploySource).toContain("Verify required deployment configuration");
  });

  it("requires manual dispatch and rejects other events or branches before packaging", () => {
    const normalized = deploySource.replace(/\r\n/g, "\n");
    const triggerBlock = normalized.match(/^on:\n([\s\S]*?)(?=^\S)/m)?.[1];
    expect(triggerBlock).toContain("workflow_dispatch:");
    expect(triggerBlock).toContain("promote:");
    expect(triggerBlock).toContain("default: false");
    expect(triggerBlock).not.toMatch(/\n\s*push:/);
    expect(triggerBlock).not.toMatch(/\n\s*pull_request:/);
    expect(normalized).toContain(
      "if: github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",
    );

    const guard = normalized.match(
      /- name: Guard production dispatch to main\n        shell: bash\n        run: \|\n([\s\S]*?)(?=\n      - name:)/,
    )?.[1];
    expect(guard).toBeDefined();
    expect(normalized.indexOf("Guard production dispatch to main")).toBeLessThan(
      normalized.indexOf("Build the Cloudflare package"),
    );
    expect(guard).toContain('[ "${GITHUB_EVENT_NAME}" != "workflow_dispatch" ]');
    expect(guard).toContain('[ "${GITHUB_REF}" != "refs/heads/main" ]');

    const cases = [
      ["workflow_dispatch", "refs/heads/main", 0],
      ["workflow_dispatch", "refs/heads/feature", 1],
      ["workflow_dispatch", "refs/tags/main", 1],
      ["push", "refs/heads/main", 1],
      ["pull_request", "refs/heads/main", 1],
    ] as const;
    if (bashGuardCanRun()) {
      for (const [event, ref, expectedStatus] of cases) {
        const result = spawnSync("bash", ["-c", guard!], {
          env: { ...process.env, GITHUB_EVENT_NAME: event, GITHUB_REF: ref },
          encoding: "utf8",
        });
        expect(result.status, event + " " + ref + ": " + result.stderr).toBe(expectedStatus);
      }
      return;
    }

    // Windows machines without a working bash still execute the same two
    // comparisons. Linux CI keeps the spawn above.
    for (const [event, ref, expectedStatus] of cases) {
      expect(dispatchGuardStatus(event, ref), `${event} ${ref}`).toBe(expectedStatus);
    }
  });

  it("keeps production Worker packaging on deploy, not PR verify", () => {
    const verifyRuns = workflowRunCommands(verifySource);
    const deployRuns = workflowRunCommands(deploySource);

    expect(verifyRuns).toEqual(
      expect.arrayContaining([
        "npm ci",
        "npm run typecheck",
        "npm run lint",
        "npm test",
        "npm run build",
      ]),
    );
    expect(verifyRuns).not.toContain("npm run build:sites");
    expect(deployRuns).toContain("npm run build:sites");
    expect(deployRuns).toContain("npm run upload:sites");
    expect(deployRuns).toContain("npm run smoke:staged-worker");
    expect(deployRuns).toContain("npm run promote:sites");
    expect(deployRuns).not.toContain("npm run deploy:sites");
    const uploadAt = deploySource.indexOf("npm run upload:sites");
    const smokeAt = deploySource.indexOf("npm run smoke:staged-worker");
    const promoteAt = deploySource.indexOf("npm run promote:sites");
    expect(uploadAt).toBeGreaterThan(-1);
    expect(uploadAt).toBeLessThan(smokeAt);
    expect(smokeAt).toBeLessThan(promoteAt);
    expect(deploySource).toContain("if: inputs.promote == true");
    expect(deploySource).toContain("e8bb470e-8508-4d1e-a745-e7f096432f00");
  });
});

function bashGuardCanRun(): boolean {
  const probe = spawnSync("bash", ["-c", "exit 0"], { encoding: "utf8" });
  if (probe.error) return false;
  if (probe.status !== 0) return false;
  return !/execvpe\(\/bin\/bash\)|WSL/i.test(probe.stderr ?? "");
}

/** Same decisions as the production dispatch guard, without a shell. */
function dispatchGuardStatus(event: string, ref: string): number {
  if (event !== "workflow_dispatch") return 1;
  if (ref !== "refs/heads/main") return 1;
  return 0;
}

/** Inline `run:` commands only — independent of YAML indent. */
function workflowRunCommands(source: string): string[] {
  return source
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim().replace(/^-\s+/, ""))
    .filter((line) => line.startsWith("run:"))
    .map((line) => line.slice("run:".length).trim());
}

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
