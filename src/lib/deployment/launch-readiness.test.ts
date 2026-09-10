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
    expect(source).toMatch(/\n    steps:\n/);
    expect(source).toContain("Production dispatch is only allowed from main");
    expect(source).toContain("health.dbReachable !== true");
    expect(source).toContain("health.launchReady !== true");
    expect(source).toContain("authenticatedWorkflowReady");
  });

  it("requires Production environment Cloudflare secrets and Clerk var with an owner settings action", () => {
    const source = readFileSync(
      path.join(process.cwd(), ".github/workflows/deploy-production.yml"),
      "utf8",
    );
    expect(source).toContain("environment: production");
    expect(source).toContain("secrets.CLOUDFLARE_ACCOUNT_ID");
    expect(source).toContain("secrets.CLOUDFLARE_API_TOKEN");
    expect(source).toContain("vars.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");
    expect(source).toContain("Missing production secret: CLOUDFLARE_ACCOUNT_ID");
    expect(source).toContain("Missing production secret: CLOUDFLARE_API_TOKEN");
    expect(source).toContain(
      "Missing production variable: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    );
    expect(source).toContain("Settings → Environments → Production");
    expect(source).toContain("settings/environments/17632088293/edit");
    expect(source).toContain("do not rerun historical release 34437900072");
    expect(source).toContain("deploy:sites");
    expect(source).not.toContain("deploy:sites:preview");
  });
});
