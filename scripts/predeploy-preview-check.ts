#!/usr/bin/env tsx
/**
 * Football-beta remote preview predeploy guard.
 * Never prints secret values or DATABASE_URL contents.
 */
import path from "node:path";
import { readFileSync } from "node:fs";
import {
  clerkSecretKeyNotRequiredForPreviewBuild,
  loadPreviewEnv,
  validatePreviewClerkPublicEnv,
} from "@/lib/deployment/load-preview-env";
import {
  PREVIEW_WRANGLER_CONFIG,
  PRODUCTION_WRANGLER_CONFIG,
  gitHeadMatchesRemoteTip,
  gitWorkingTreeClean,
  loadWranglerConfig,
  summarizeChecks,
  toolsDirWouldBePackaged,
  validatePreviewRuntimeEnv,
  validatePreviewWranglerIsolation,
  type PreviewCheckResult,
} from "@/lib/deployment/preview-environment";

// Preview-only loader (also applied by run-with-preview-env.ts wrapper).
// Do not load .env.production.local — Next auto-loads that for ordinary builds only.
loadPreviewEnv({ override: true });

function printCheck(check: PreviewCheckResult) {
  const icon = check.status === "pass" ? "✓" : "✗";
  console.log(`${icon} ${check.key}: ${check.detail}`);
}

function main() {
  const repoRoot = process.cwd();
  console.log("Preview predeploy check (no deploy)...\n");

  const previewPath = path.join(repoRoot, PREVIEW_WRANGLER_CONFIG);
  const productionPath = path.join(repoRoot, PRODUCTION_WRANGLER_CONFIG);
  const previewSource = readFileSync(previewPath, "utf8");
  const preview = loadWranglerConfig(previewPath);
  const production = loadWranglerConfig(productionPath);

  // Align shell guard defaults with preview Wrangler vars when unset locally.
  if (!process.env.APP_ENV?.trim() && preview.vars?.APP_ENV) {
    process.env.APP_ENV = preview.vars.APP_ENV;
  }
  if (
    !process.env.RECRUITING_BOARD_SESSION_STORE?.trim() &&
    preview.vars?.RECRUITING_BOARD_SESSION_STORE
  ) {
    process.env.RECRUITING_BOARD_SESSION_STORE =
      preview.vars.RECRUITING_BOARD_SESSION_STORE;
  }

  const staticChecks: PreviewCheckResult[] = [
    ...validatePreviewWranglerIsolation(preview, production, previewSource),
    toolsDirWouldBePackaged(repoRoot),
  ];
  const releaseChecks: PreviewCheckResult[] = [
    gitWorkingTreeClean(repoRoot),
    gitHeadMatchesRemoteTip(repoRoot),
  ];
  const infraChecks = validatePreviewRuntimeEnv(process.env);
  const clerkChecks: PreviewCheckResult[] = [
    ...validatePreviewClerkPublicEnv(process.env),
    clerkSecretKeyNotRequiredForPreviewBuild(),
  ];
  const checks: PreviewCheckResult[] = [
    ...staticChecks,
    ...releaseChecks,
    ...infraChecks,
    ...clerkChecks,
  ];

  for (const check of checks) {
    printCheck(check);
  }

  const summary = summarizeChecks(checks);
  console.log(
    `\nSummary: ${summary.passed} pass · ${summary.failed} fail`,
  );

  if (summary.failed > 0) {
    const staticFailed = summarizeChecks(staticChecks).failedKeys;
    const releaseFailed = summarizeChecks(releaseChecks).failedKeys;
    const infraFailed = summarizeChecks(infraChecks).failedKeys;
    const clerkFailed = summarizeChecks(clerkChecks).failedKeys;

    console.error("\nPreview predeploy blocked.");
    if (staticFailed.length) {
      console.error("Configuration isolation failures:");
      for (const key of staticFailed) console.error(`  - ${key}`);
    }
    if (releaseFailed.length) {
      console.error("Release hygiene failures (clean tree + pushed SHA):");
      for (const key of releaseFailed) console.error(`  - ${key}`);
    }
    if (infraFailed.length) {
      console.error(
        "Infrastructure credential / database failures (not config defects):",
      );
      for (const key of infraFailed) console.error(`  - ${key}`);
    }
    if (clerkFailed.length) {
      console.error("Clerk preview public variable failures (presence-only):");
      for (const key of clerkFailed) console.error(`  - ${key}`);
    }
    process.exit(1);
  }

  console.log("\nPreview predeploy check passed.");
}

main();
