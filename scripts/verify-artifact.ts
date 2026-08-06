#!/usr/bin/env tsx
/**
 * Standalone artifact privacy inspection.
 *
 * Runnable independently of a build so CI, a release reviewer, or an operator
 * can audit an existing `.open-next` package. Exits non-zero on any forbidden
 * path. Prints paths and rule names only — never file contents.
 *
 *   npm run verify:artifact
 */
import { existsSync } from "node:fs";
import path from "node:path";
import {
  OPEN_NEXT_DIR,
  describeFinding,
  scanArtifactForForbiddenPaths,
} from "@/lib/deployment/artifact-guard";

function main() {
  const artifactRoot = path.join(process.cwd(), OPEN_NEXT_DIR);

  if (!existsSync(artifactRoot)) {
    console.error(
      `✗ ${OPEN_NEXT_DIR} not found — run "npm run build:sites" before verifying.`,
    );
    process.exit(1);
  }

  const scan = scanArtifactForForbiddenPaths(artifactRoot);

  console.log(`Scanned ${scan.filesScanned} files under ${OPEN_NEXT_DIR}`);

  if (scan.advisory.length > 0) {
    console.warn(`\nAdvisory (${scan.advisory.length}):`);
    for (const finding of scan.advisory) {
      console.warn(`  ${describeFinding(finding)}`);
    }
  }

  if (scan.forbidden.length > 0) {
    console.error(`\n✗ Forbidden content present (${scan.forbidden.length}):`);
    for (const finding of scan.forbidden) {
      console.error(`  ${describeFinding(finding)}`);
    }
    process.exit(1);
  }

  console.log("\n✓ No forbidden content in the deployment package");
  process.exit(0);
}

main();
