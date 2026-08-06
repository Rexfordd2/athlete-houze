#!/usr/bin/env tsx
/**
 * Production OpenNext build for the `athlete-houze` Worker.
 *
 * `outputFileTracingExcludes` does not reliably keep operator-only trees out of
 * the traced server bundle, so the packaged output is scanned directly. Athlete
 * intake data, engine outputs, local env files and the session store must never
 * ship inside a deployed Worker package.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import {
  OPEN_NEXT_DIR,
  describeFinding,
  scanArtifactForForbiddenPaths,
  scrubForbiddenArtifactPaths,
} from "@/lib/deployment/artifact-guard";
import { PRODUCTION_WRANGLER_CONFIG } from "@/lib/deployment/preview-environment";

function main() {
  console.log(`> Production OpenNext build using ${PRODUCTION_WRANGLER_CONFIG}`);

  const result = spawnSync("npx", ["opennextjs-cloudflare", "build"], {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });

  if ((result.status ?? 1) !== 0) {
    process.exit(result.status ?? 1);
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
  process.exit(0);
}

main();
