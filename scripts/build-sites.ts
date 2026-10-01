#!/usr/bin/env tsx
/**
 * Production OpenNext build for the `athlete-houze` Worker.
 *
 * `outputFileTracingExcludes` does not reliably keep operator-only trees out of
 * the traced server bundle, so the packaged output is scanned directly. Athlete
 * intake data, engine outputs, local env files and the session store must never
 * ship inside a deployed Worker package.
 *
 * Before packaging, the current Git HEAD SHA is baked into the Worker artifact
 * as `releaseSha` for `/api/healthz`. Missing Git metadata yields null rather
 * than a fabricated value. The marker file is restored to null after packaging
 * so the working tree stays clean.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import {
  OPEN_NEXT_DIR,
  describeFinding,
  scanArtifactForForbiddenPaths,
  scrubForbiddenArtifactPaths,
} from "@/lib/deployment/artifact-guard";
import {
  loadProductionReleaseEnvFile,
  productionBuildChildEnv,
  resolveProductionClerkInputs,
} from "@/lib/deployment/load-production-release-env";
import { PRODUCTION_WRANGLER_CONFIG } from "@/lib/deployment/preview-environment";
import { withBakedReleaseMarker } from "@/lib/deployment/release-marker";
import {
  normalizeReleaseSha,
  resolveGitHeadSha,
} from "@/lib/deployment/release-sha";

function main() {
  const headSha = resolveGitHeadSha();
  const releaseSha = normalizeReleaseSha(headSha);

  if (releaseSha) {
    console.log(`> Baking releaseSha ${releaseSha} into Worker artifact`);
  } else {
    console.warn(
      "! Git HEAD SHA unavailable — baking releaseSha: null (not fabricated)",
    );
  }

  console.log(`> Production OpenNext build using ${PRODUCTION_WRANGLER_CONFIG}`);

  const releaseEnv = loadProductionReleaseEnvFile();
  const clerk = resolveProductionClerkInputs(releaseEnv);
  console.log(`> Production Clerk publishable class: ${clerk.publishableClass}`);
  const childEnv = productionBuildChildEnv(clerk);

  const buildStatus = withBakedReleaseMarker(releaseSha, () => {
    const result = spawnSync("npx", ["opennextjs-cloudflare", "build"], {
      stdio: "inherit",
      shell: process.platform === "win32",
      env: {
        ...childEnv,
        ...(releaseSha
          ? { RELEASE_SHA: releaseSha, NEXT_PUBLIC_RELEASE_SHA: releaseSha }
          : {}),
      },
    });
    return result.status ?? 1;
  });

  if (buildStatus !== 0) {
    process.exit(buildStatus);
  }

  const artifactRoot = path.join(process.cwd(), OPEN_NEXT_DIR);

  const removed = scrubForbiddenArtifactPaths(artifactRoot);
  if (removed.length > 0) {
    console.warn(
      `! Removed ${removed.length} forbidden path(s) from ${OPEN_NEXT_DIR} — verify outputFileTracingExcludes.`,
    );
    for (const relativePath of removed) {
      console.warn(`  - ${relativePath}`);
    }
  }

  const scan = scanArtifactForForbiddenPaths(artifactRoot);
  if (scan.forbidden.length > 0) {
    console.error("✗ Refusing build: forbidden content remains in the package");
    for (const finding of scan.forbidden) {
      console.error(`  ${describeFinding(finding)}`);
    }
    process.exit(1);
  }

  for (const finding of scan.advisory) {
    console.warn(`! ${describeFinding(finding)}`);
  }

  console.log(
    `✓ Production package clean (${scan.filesScanned} files scanned, ${scan.advisory.length} advisory)`,
  );
  if (releaseSha) {
    console.log(`✓ Artifact releaseSha baked: ${releaseSha}`);
  }
  process.exit(0);
}

main();
