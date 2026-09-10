#!/usr/bin/env tsx
/**
 * OpenNext build for the isolated football-beta preview Worker.
 * Avoids baking production apex hosts into NEXT_PUBLIC_SITE_URL.
 *
 * Authenticated preview packaging:
 * - NEXT_PUBLIC_DEMO_MODE is forced false so signed-in athlete resolution
 *   is not the demo-hint path.
 * - The current Git HEAD SHA is baked into the artifact the same way
 *   production `scripts/build-sites.ts` does, then the tracked marker is
 *   restored even if packaging fails.
 * - The packaged output is scrubbed and scanned with the shared artifact
 *   guard (env files, fixtures, tools/, session store) — not a tools-only
 *   leftover check.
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
  loadPreviewEnv,
  previewClerkPublicEnvReady,
  validatePreviewClerkPublicEnv,
} from "@/lib/deployment/load-preview-env";
import {
  PREVIEW_WRANGLER_CONFIG,
  PREVIEW_WORKERS_DEV_URL_PATTERN,
  isForbiddenProductionSiteUrl,
} from "@/lib/deployment/preview-environment";
import { withBakedReleaseMarker } from "@/lib/deployment/release-marker";
import {
  normalizeReleaseSha,
  resolveGitHeadSha,
} from "@/lib/deployment/release-sha";

function main() {
  // Defense in depth when invoked outside run-with-preview-env.ts
  loadPreviewEnv({ override: true });
  if (!previewClerkPublicEnvReady(process.env)) {
    for (const check of validatePreviewClerkPublicEnv(process.env)) {
      if (check.status === "fail") {
        console.error(`✗ ${check.key}: ${check.detail}`);
      }
    }
    console.error(
      "✗ Preview build refused: required Clerk public variables missing in .env.preview.local",
    );
    process.exit(1);
  }

  const env = { ...process.env };

  const siteUrl =
    env.PREVIEW_SITE_URL?.trim() ||
    env.NEXT_PUBLIC_SITE_URL?.trim() ||
    PREVIEW_WORKERS_DEV_URL_PATTERN;

  if (isForbiddenProductionSiteUrl(siteUrl)) {
    console.error(
      "✗ Preview build refused: NEXT_PUBLIC_SITE_URL / PREVIEW_SITE_URL points at production apex.",
    );
    console.error(
      `  Use https://beta.athletehouze.com or ${PREVIEW_WORKERS_DEV_URL_PATTERN}.`,
    );
    process.exit(1);
  }

  env.NEXT_PUBLIC_SITE_URL = siteUrl;
  env.NEXT_PUBLIC_ENABLE_COACH_REVIEW = "false";
  env.NEXT_PUBLIC_DEMO_MODE = "false";
  env.APP_ENV = env.APP_ENV?.trim() || "preview";

  const headSha = resolveGitHeadSha();
  const releaseSha = normalizeReleaseSha(headSha);
  if (releaseSha) {
    console.log(`> Baking preview releaseSha ${releaseSha} into Worker artifact`);
  } else {
    console.warn(
      "! Git HEAD SHA unavailable — baking releaseSha: null (not fabricated)",
    );
  }

  console.log(`> Preview OpenNext build using ${PREVIEW_WRANGLER_CONFIG}`);
  console.log(`> NEXT_PUBLIC_SITE_URL host label only: ${new URL(siteUrl).host}`);
  console.log("> NEXT_PUBLIC_DEMO_MODE=false (authenticated preview)");

  const buildStatus = withBakedReleaseMarker(releaseSha, () => {
    const result = spawnSync(
      "npx",
      ["opennextjs-cloudflare", "build", "--config", PREVIEW_WRANGLER_CONFIG],
      {
        stdio: "inherit",
        shell: process.platform === "win32",
        env: {
          ...env,
          ...(releaseSha
            ? { RELEASE_SHA: releaseSha, NEXT_PUBLIC_RELEASE_SHA: releaseSha }
            : {}),
        },
      },
    );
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
    console.error("✗ Refusing preview build: forbidden content remains in the package");
    for (const finding of scan.forbidden) {
      console.error(`  ${describeFinding(finding)}`);
    }
    process.exit(1);
  }

  for (const finding of scan.advisory) {
    console.warn(`! ${describeFinding(finding)}`);
  }

  console.log(
    `✓ Preview package clean (${scan.filesScanned} files scanned, ${scan.advisory.length} advisory)`,
  );
  if (releaseSha) {
    console.log(`✓ Artifact releaseSha baked: ${releaseSha}`);
  }
  process.exit(0);
}

main();
