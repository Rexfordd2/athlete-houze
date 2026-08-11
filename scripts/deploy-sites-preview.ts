#!/usr/bin/env tsx
/**
 * Deploy the football-beta preview Worker using wrangler.preview.jsonc only.
 * Does not touch production wrangler.jsonc / athlete-houze.
 */
import { spawnSync } from "node:child_process";
import { loadPreviewEnv } from "@/lib/deployment/load-preview-env";
import {
  PREVIEW_WRANGLER_CONFIG,
  findBundledToolsPath,
  scrubToolsFromOpenNextBundle,
} from "@/lib/deployment/preview-environment";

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

  const scrubbed = scrubToolsFromOpenNextBundle(process.cwd());
  if (scrubbed.length > 0) {
    console.warn(
      `! Scrubbed tools/ from .open-next before deploy (${scrubbed.length} path(s)).`,
    );
  }
  const leak = findBundledToolsPath(process.cwd());
  if (leak) {
    console.error(`✗ Refusing deploy: tools/ present in package at ${leak}`);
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
  run("npx", [
    "wrangler",
    "deploy",
    "--config",
    PREVIEW_WRANGLER_CONFIG,
    "--keep-vars",
    "--minify",
  ]);

  console.log("\nPreview deploy command finished.");
  console.log(
    "Set SITE_URL to the preview workers.dev URL, then run: npm run smoke:preview",
  );
}

main();
