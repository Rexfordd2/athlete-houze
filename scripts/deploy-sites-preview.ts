#!/usr/bin/env tsx
/**
 * Deploy the football-beta preview Worker using wrangler.preview.jsonc only.
 * Does not touch production wrangler.jsonc / athlete-houze.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import {
  OPEN_NEXT_DIR,
  describeFinding,
  scanArtifactForForbiddenPaths,
  scrubForbiddenArtifactPaths,
} from "@/lib/deployment/artifact-guard";
import { loadPreviewEnv } from "@/lib/deployment/load-preview-env";
import { PREVIEW_WRANGLER_CONFIG } from "@/lib/deployment/preview-environment";

loadPreviewEnv({ override: true });

function run(command: string, args: string[]) {
  console.log(`\n> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function main() {
  console.log("Football-beta preview deploy (isolated Worker)...");
  console.log(`Config: ${PREVIEW_WRANGLER_CONFIG}`);
  console.log("Production Worker athlete-houze will not be selected.\n");

  run("npm", ["run", "predeploy:preview"]);

  const artifactRoot = path.join(process.cwd(), OPEN_NEXT_DIR);
  const scrubbed = scrubForbiddenArtifactPaths(artifactRoot);
  if (scrubbed.length > 0) {
    console.warn(
      `! Scrubbed ${scrubbed.length} forbidden path(s) from ${OPEN_NEXT_DIR} before deploy.`,
    );
  }
  const scan = scanArtifactForForbiddenPaths(artifactRoot);
  if (scan.forbidden.length > 0) {
    console.error("✗ Refusing deploy: forbidden content remains in the package");
    for (const finding of scan.forbidden) {
      console.error(`  ${describeFinding(finding)}`);
    }
    process.exit(1);
  }

  run("npx", [
    "opennextjs-cloudflare",
    "deploy",
    "--config",
    PREVIEW_WRANGLER_CONFIG,
  ]);

  // OpenNext's deploy helper can exit successfully without uploading a new
  // Worker version on Windows. Always publish the built `.open-next/worker.js`
  // through wrangler so preview routes match the local build.
  const extraVars: string[] = [];
  const assertion = process.env.PREVIEW_DATABASE_ASSERTION?.trim();
  const fingerprint = process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT?.trim();
  if (assertion) {
    extraVars.push("--var", `PREVIEW_DATABASE_ASSERTION:${assertion}`);
  }
  if (fingerprint) {
    extraVars.push("--var", `PRODUCTION_DATABASE_HOST_FINGERPRINT:${fingerprint}`);
  }

  run("npx", [
    "wrangler",
    "deploy",
    "--config",
    PREVIEW_WRANGLER_CONFIG,
    "--keep-vars",
    "--minify",
    ...extraVars,
  ]);

  console.log("\nPreview deploy command finished.");
  console.log(
    "Set SITE_URL to the preview workers.dev URL, then run: npm run smoke:preview",
  );
}

main();
