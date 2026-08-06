#!/usr/bin/env tsx
/**
 * Production OpenNext build for the `athlete-houze` Worker.
 *
 * `outputFileTracingExcludes` does not reliably keep `tools/` out of the traced
 * server bundle, so the preview pipeline already scrubs and re-verifies it. The
 * production pipeline needs the same guarantee: `tools/football-contact-engine`
 * holds real athlete intake rows (including minors) and must never ship inside a
 * deployed Worker package.
 */
import { spawnSync } from "node:child_process";
import {
  PRODUCTION_WRANGLER_CONFIG,
  findBundledToolsPath,
  scrubToolsFromOpenNextBundle,
} from "@/lib/deployment/preview-environment";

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

  const scrubbed = scrubToolsFromOpenNextBundle(process.cwd());
  if (scrubbed.length > 0) {
    console.warn(
      `! Removed traced tools/ paths from .open-next (${scrubbed.length}) — verify outputFileTracingExcludes.`,
    );
  }

  const remaining = findBundledToolsPath(process.cwd());
  if (remaining) {
    console.error(`✗ tools/ still present in deployment package: ${remaining}`);
    process.exit(1);
  }

  console.log("✓ Production bundle excludes tools/");
  process.exit(0);
}

main();
