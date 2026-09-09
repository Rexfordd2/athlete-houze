import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  PREVIEW_APP_ENV,
  PREVIEW_WORKER_NAME,
  PREVIEW_WRANGLER_CONFIG,
  PRODUCTION_WORKER_NAME,
  PRODUCTION_WRANGLER_CONFIG,
  configMentionsProductionHost,
  isClassifiedProductionDatabase,
  isForbiddenProductionSiteUrl,
  loadWranglerConfig,
  packageScriptsSelectProductionConfig,
  packageScriptsSelectPreviewConfig,
  previewCustomDomainPolicy,
  previewDatabaseAssertionAccepted,
  summarizeChecks,
  toolsDirWouldBePackaged,
  gitHeadMatchesRemoteTip,
  validatePreviewRuntimeEnv,
  validatePreviewWranglerIsolation,
} from "./preview-environment";

const root = process.cwd();

describe("football-beta preview environment isolation", () => {
  it("preview Worker name differs from production", () => {
    const preview = loadWranglerConfig(path.join(root, PREVIEW_WRANGLER_CONFIG));
    const production = loadWranglerConfig(
      path.join(root, PRODUCTION_WRANGLER_CONFIG),
    );
    expect(preview.name).toBe(PREVIEW_WORKER_NAME);
    expect(production.name).toBe(PRODUCTION_WORKER_NAME);
    expect(preview.name).not.toBe(production.name);
  });

  it("preview allows only the branded beta custom domain (not apex/www)", () => {
    const previewPath = path.join(root, PREVIEW_WRANGLER_CONFIG);
    const source = readFileSync(previewPath, "utf8");
    const preview = loadWranglerConfig(previewPath);
    const patterns = (preview.routes ?? []).map((route) =>
      typeof route === "string" ? route : route.pattern,
    );
    expect(patterns).toEqual(["beta.athletehouze.com"]);
    expect(configMentionsProductionHost(source)).toBe(false);
    expect(configMentionsProductionHost('"athletehouze.com"')).toBe(true);
    expect(configMentionsProductionHost('"www.athletehouze.com"')).toBe(true);
    expect(configMentionsProductionHost('"beta.athletehouze.com"')).toBe(false);
    expect(isForbiddenProductionSiteUrl("https://athletehouze.com")).toBe(true);
    expect(isForbiddenProductionSiteUrl("https://www.athletehouze.com")).toBe(
      true,
    );
    expect(isForbiddenProductionSiteUrl("https://beta.athletehouze.com")).toBe(
      false,
    );
    expect(
      isForbiddenProductionSiteUrl(
        "https://athlete-houze-football-beta-preview.athlete-houze.workers.dev",
      ),
    ).toBe(false);
    expect(preview.workers_dev).toBe(true);
    expect(preview.vars?.APP_ENV).toBe(PREVIEW_APP_ENV);
    expect(previewCustomDomainPolicy(preview, source).status).toBe("pass");
  });

  it("production configuration remains unchanged", () => {
    const production = loadWranglerConfig(
      path.join(root, PRODUCTION_WRANGLER_CONFIG),
    );
    expect(production.name).toBe(PRODUCTION_WORKER_NAME);
    const patterns = (production.routes ?? []).map((route) =>
      typeof route === "string" ? route : route.pattern,
    );
    expect(patterns).toContain("athletehouze.com");
    expect(patterns).toContain("www.athletehouze.com");
  });

  it("preview deploy command selects preview configuration", () => {
    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf8"),
    ) as { scripts?: Record<string, string> };
    expect(packageScriptsSelectPreviewConfig(pkg)).toBe(true);
    expect(pkg.scripts?.["deploy:sites:preview"]).toContain(
      "deploy-sites-preview",
    );
    const deployScript = readFileSync(
      path.join(root, "scripts/deploy-sites-preview.ts"),
      "utf8",
    );
    const buildScript = readFileSync(
      path.join(root, "scripts/build-sites-preview.ts"),
      "utf8",
    );
    expect(deployScript).toContain("PREVIEW_WRANGLER_CONFIG");
    expect(deployScript).toContain("opennextjs-cloudflare");
    expect(deployScript).toContain("deploy");
    expect(deployScript).toContain('"--config"');
    expect(buildScript).toContain("PREVIEW_WRANGLER_CONFIG");
    expect(buildScript).toContain("opennextjs-cloudflare");
    expect(buildScript).toContain("build");
    expect(buildScript).toContain('"--config"');
    expect(PREVIEW_WRANGLER_CONFIG).toBe("wrangler.preview.jsonc");
  });

  it("production deploy command selects production configuration", () => {
    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf8"),
    ) as { scripts?: Record<string, string> };
    expect(packageScriptsSelectProductionConfig(pkg)).toBe(true);
    expect(pkg.scripts?.["deploy:sites"]).toContain("scripts/deploy-sites.ts");
    expect(pkg.scripts?.["deploy:sites"]).not.toContain(
      PREVIEW_WRANGLER_CONFIG,
    );
    expect(pkg.scripts?.["build:sites"]).toContain("scripts/build-sites.ts");
    expect(pkg.scripts?.["build:sites"]).not.toContain(PREVIEW_WRANGLER_CONFIG);
  });

  it("production build and deploy refuse packages containing tools/", () => {
    const buildScript = readFileSync(
      path.join(root, "scripts/build-sites.ts"),
      "utf8",
    );
    const deployScript = readFileSync(
      path.join(root, "scripts/deploy-sites.ts"),
      "utf8",
    );
    for (const script of [buildScript, deployScript]) {
      expect(script).toContain("scrubForbiddenArtifactPaths");
      expect(script).toContain("scanArtifactForForbiddenPaths");
      expect(script).toContain("process.exit(1)");
      expect(script).not.toContain(PREVIEW_WRANGLER_CONFIG);
    }
  });

  it("preview build and deploy use the same artifact guard, not a tools-only leftover scrub", () => {
    const buildScript = readFileSync(
      path.join(root, "scripts/build-sites-preview.ts"),
      "utf8",
    );
    const deployScript = readFileSync(
      path.join(root, "scripts/deploy-sites-preview.ts"),
      "utf8",
    );
    for (const script of [buildScript, deployScript]) {
      expect(script).toContain("scrubForbiddenArtifactPaths");
      expect(script).toContain("scanArtifactForForbiddenPaths");
      expect(script).not.toContain("scrubToolsFromOpenNextBundle");
    }
    expect(buildScript).toContain('env.NEXT_PUBLIC_DEMO_MODE = "false"');
    expect(buildScript).toContain("withBakedReleaseMarker");
    expect(deployScript).toContain("process.env.PREVIEW_DATABASE_ASSERTION");
    expect(deployScript).toContain("process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT");
    expect(deployScript).toContain('"--var"');
  });

  it("tools/ is absent from preview deployment inputs", () => {
    const result = toolsDirWouldBePackaged(root);
    expect(result.status).toBe("pass");
  });

  it("APP_ENV preview is enforced in preview Wrangler vars", () => {
    const preview = loadWranglerConfig(path.join(root, PREVIEW_WRANGLER_CONFIG));
    const production = loadWranglerConfig(
      path.join(root, PRODUCTION_WRANGLER_CONFIG),
    );
    const source = readFileSync(
      path.join(root, PREVIEW_WRANGLER_CONFIG),
      "utf8",
    );
    const checks = validatePreviewWranglerIsolation(preview, production, source);
    const appEnv = checks.find((c) => c.key === "preview_app_env");
    expect(appEnv?.status).toBe("pass");
    const aiBinding = checks.find((c) => c.key === "preview_workers_ai_binding");
    expect(aiBinding?.status).toBe("pass");
    const aiProvider = checks.find((c) => c.key === "preview_ai_provider_workers_ai");
    expect(aiProvider?.status).toBe("pass");
    const prodAi = checks.find((c) => c.key === "production_no_workers_ai_binding");
    expect(prodAi?.status).toBe("pass");
  });

  it("missing preview database configuration fails closed", () => {
    const checks = validatePreviewRuntimeEnv({
      APP_ENV: "preview",
      PREVIEW_DATABASE_ASSERTION: "confirmed_non_production",
      RECRUITING_BOARD_SESSION_STORE: "db",
      DEMO_ATHLETE_ID: "demo",
      RECRUITING_ENGINE_SERVICE_URL: "https://engine.example.com",
      RECRUITING_ENGINE_SERVICE_TOKEN: "token",
    });
    const db = checks.find((c) => c.key === "database_url_present");
    expect(db?.status).toBe("fail");
    expect(summarizeChecks(checks).failed).toBeGreaterThan(0);
  });

  it("production database classification fails closed", () => {
    const checks = validatePreviewRuntimeEnv({
      APP_ENV: "preview",
      DATABASE_URL: "postgresql://u:p@prod-db.example.com:5432/app",
      PRODUCTION_DATABASE_HOST_FINGERPRINT: "prod-db.example.com",
      PREVIEW_DATABASE_ASSERTION: "confirmed_non_production",
      RECRUITING_BOARD_SESSION_STORE: "db",
      DEMO_ATHLETE_ID: "demo",
      RECRUITING_ENGINE_SERVICE_URL: "https://engine.example.com",
      RECRUITING_ENGINE_SERVICE_TOKEN: "token",
    });
    const classified = checks.find((c) => c.key === "database_not_production");
    expect(classified?.status).toBe("fail");
    expect(
      isClassifiedProductionDatabase(
        "postgresql://u:p@prod-db.example.com:5432/app",
        "prod-db.example.com",
      ),
    ).toBe(true);
  });

  it("missing PREVIEW_DATABASE_ASSERTION fails closed", () => {
    expect(previewDatabaseAssertionAccepted(undefined)).toBe(false);
    expect(previewDatabaseAssertionAccepted("yes")).toBe(false);
    expect(previewDatabaseAssertionAccepted("confirmed_non_production")).toBe(
      true,
    );
  });

  it("dirty working tree and mismatched remote SHA fail closed via helpers", () => {
    const gitCleanSource = readFileSync(
      path.join(root, "src/lib/deployment/preview-environment.ts"),
      "utf8",
    );
    expect(gitCleanSource).toContain("gitWorkingTreeClean");
    expect(gitCleanSource).toContain("gitHeadMatchesRemoteTip");
    expect(gitCleanSource).toContain("working tree is dirty");
    expect(gitCleanSource).toContain("does not match");
    expect(gitCleanSource).toContain("@{u}");
    expect(gitCleanSource).not.toContain("feat/mvp-static-shell");

    const predeploy = readFileSync(
      path.join(root, "scripts/predeploy-preview-check.ts"),
      "utf8",
    );
    expect(predeploy).toContain("gitWorkingTreeClean");
    expect(predeploy).toContain("gitHeadMatchesRemoteTip");
  });

  it("gitHeadMatchesRemoteTip uses the current upstream, not a retired branch name", () => {
    const work = mkdtempSync(path.join(tmpdir(), "ah-git-tip-work-"));
    const bare = mkdtempSync(path.join(tmpdir(), "ah-git-tip-bare-"));
    const git = (cwd: string, args: string[]) => {
      const result = spawnSync("git", args, { cwd, encoding: "utf8" });
      expect(result.status, result.stderr || result.stdout).toBe(0);
    };

    try {
      git(bare, ["init", "--bare"]);
      git(work, ["init", "-b", "preview-tip"]);
      git(work, ["config", "user.email", "ci@example.test"]);
      git(work, ["config", "user.name", "ci"]);
      writeFileSync(path.join(work, "README"), "tip\n");
      git(work, ["add", "README"]);
      git(work, ["commit", "-m", "init"]);
      git(work, ["remote", "add", "origin", bare]);
      git(work, ["push", "-u", "origin", "HEAD"]);

      const matched = gitHeadMatchesRemoteTip(work);
      expect(matched.status).toBe("pass");
      expect(matched.detail).toContain("@{u}");

      writeFileSync(path.join(work, "README"), "ahead\n");
      git(work, ["add", "README"]);
      git(work, ["commit", "-m", "ahead"]);
      const ahead = gitHeadMatchesRemoteTip(work);
      expect(ahead.status).toBe("fail");
      expect(ahead.detail).toContain("does not match @{u}");
    } finally {
      rmSync(work, { recursive: true, force: true });
      rmSync(bare, { recursive: true, force: true });
    }
  });
});
