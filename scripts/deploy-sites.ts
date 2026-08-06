#!/usr/bin/env tsx
/**
 * Production deploy for the `athlete-houze` Worker.
 *
 * Refuses to upload a package that still contains `tools/` (real athlete intake
 * rows, including minors). Mirrors the preview deploy guard so a bundle can only
 * reach production after the same privacy check.
 */
import { spawnSync } from "node:child_process";
import {
  findBundledToolsPath,
  scrubToolsFromOpenNextBundle,
} from "@/lib/deployment/preview-environment";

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

  run("npx", ["opennextjs-cloudflare", "deploy"]);

  console.log("\nProduction deploy command finished.");
}

main();
