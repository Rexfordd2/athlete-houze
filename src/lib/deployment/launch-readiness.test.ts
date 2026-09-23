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

  it("keeps an executable steps block and a main-only dispatch guard", () => {
    const deployNormalized = deploySource.replace(/\r\n/g, "\n");
    expect(deployNormalized).toMatch(/\n    steps:\n/);
    expect(deploySource).toContain("Production dispatch is only allowed from main");
    expect(deploySource).toContain("health.dbReachable !== true");
    expect(deploySource).toContain("health.launchReady !== true");
    expect(deploySource).toContain("authenticatedWorkflowReady");
    expect(deploySource).toMatch(/environment:\s*production/);
    expect(deploySource).toContain("Verify required deployment configuration");
  });

  it("requires manual dispatch and rejects other events or branches before packaging", () => {
    const normalized = deploySource.replace(/\r\n/g, "\n");
    const triggerBlock = normalized.match(/^on:\n([\s\S]*?)(?=^\S)/m)?.[1];
    expect(triggerBlock?.trim()).toBe("workflow_dispatch:");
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
    for (const [event, ref, expectedStatus] of [
      ["workflow_dispatch", "refs/heads/main", 0],
      ["workflow_dispatch", "refs/heads/feature", 1],
      ["workflow_dispatch", "refs/tags/main", 1],
      ["push", "refs/heads/main", 1],
      ["pull_request", "refs/heads/main", 1],
    ] as const) {
      const result = spawnSync("bash", ["-c", guard!], {
        env: { ...process.env, GITHUB_EVENT_NAME: event, GITHUB_REF: ref },
        encoding: "utf8",
      });
      expect(result.status, event + " " + ref + ": " + result.stderr).toBe(expectedStatus);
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
  });
});

/** Inline `run:` commands only — independent of YAML indent. */
function workflowRunCommands(source: string): string[] {
  return source
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim().replace(/^-\s+/, ""))
    .filter((line) => line.startsWith("run:"))
    .map((line) => line.slice("run:".length).trim());
}
