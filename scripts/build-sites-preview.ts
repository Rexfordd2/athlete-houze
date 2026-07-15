#!/usr/bin/env tsx
/**
 * OpenNext build for the isolated football-beta preview Worker.
 * Avoids baking production apex hosts into NEXT_PUBLIC_SITE_URL.
 */
import { spawnSync } from "node:child_process";
import {
  PREVIEW_WRANGLER_CONFIG,
  PREVIEW_WORKERS_DEV_URL_PATTERN,
  findBundledToolsPath,
  scrubToolsFromOpenNextBundle,
} from "@/lib/deployment/preview-environment";

function main() {
  const env = { ...process.env };

  const siteUrl =
    env.PREVIEW_SITE_URL?.trim() ||
    env.NEXT_PUBLIC_SITE_URL?.trim() ||
    PREVIEW_WORKERS_DEV_URL_PATTERN;

  const lower = siteUrl.toLowerCase();
  if (
    lower.includes("://athletehouze.com") ||
    lower.includes("://www.athletehouze.com") ||
    lower === "https://athletehouze.com" ||
    lower === "http://athletehouze.com"
  ) {
    console.error(
      "✗ Preview build refused: NEXT_PUBLIC_SITE_URL / PREVIEW_SITE_URL points at production apex.",
    );
    console.error(
      `  Use a workers.dev preview URL (e.g. ${PREVIEW_WORKERS_DEV_URL_PATTERN}).`,
    );
    process.exit(1);
  }

  env.NEXT_PUBLIC_SITE_URL = siteUrl;
  env.NEXT_PUBLIC_ENABLE_COACH_REVIEW = "false";
  if (!env.NEXT_PUBLIC_DEMO_MODE?.trim()) {
    env.NEXT_PUBLIC_DEMO_MODE = "true";
  }
  env.APP_ENV = env.APP_ENV?.trim() || "preview";

  console.log(`> Preview OpenNext build using ${PREVIEW_WRANGLER_CONFIG}`);
  console.log(`> NEXT_PUBLIC_SITE_URL host label only: ${new URL(siteUrl).host}`);

  const result = spawnSync(
    "npx",
    ["opennextjs-cloudflare", "build", "--config", PREVIEW_WRANGLER_CONFIG],
    {
      stdio: "inherit",
      shell: process.platform === "win32",
      env,
    },
  );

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

  console.log("✓ Preview bundle excludes tools/");
  process.exit(0);
}

main();
