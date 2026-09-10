#!/usr/bin/env tsx
/**
 * Production deploy for the `athlete-houze` Worker.
 *
 * Refuses to upload a package containing operator-only data (athlete intake,
 * engine outputs, local env files, session store). Mirrors the build guard so a
 * package can only reach production after the same privacy check.
 *
 * When Git HEAD resolves to a full SHA, that value is attached as Wrangler
 * `--message` / `--tag` annotations alongside the baked `/api/healthz.releaseSha`.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import {
  OPEN_NEXT_DIR,
  describeFinding,
  scanArtifactForForbiddenPaths,
  scrubForbiddenArtifactPaths,
} from "@/lib/deployment/artifact-guard";
import { resolveGitHeadSha } from "@/lib/deployment/release-sha";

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
  const githubRef = process.env.GITHUB_REF?.trim();
  const githubEvent = process.env.GITHUB_EVENT_NAME?.trim();
  if (
    (githubEvent === "workflow_dispatch" || githubEvent === "push") &&
    githubRef &&
    githubRef !== "refs/heads/main"
  ) {
    console.error(
      `✗ Refusing production deploy: ${githubEvent} is not on main (${githubRef}).`,
    );
    process.exit(1);
  }

  const artifactRoot = path.join(process.cwd(), OPEN_NEXT_DIR);

  const removed = scrubForbiddenArtifactPaths(artifactRoot);
  if (removed.length > 0) {
    console.warn(
      `! Scrubbed ${removed.length} forbidden path(s) from ${OPEN_NEXT_DIR} before deploy.`,
    );
    for (const relativePath of removed) {
      console.warn(`  - ${relativePath}`);
    }
  }

  const scan = scanArtifactForForbiddenPaths(artifactRoot);
  if (scan.forbidden.length > 0) {
    console.error("✗ Refusing deploy: forbidden content present in the package");
    for (const finding of scan.forbidden) {
      console.error(`  ${describeFinding(finding)}`);
    }
    process.exit(1);
  }

  for (const finding of scan.advisory) {
    console.warn(`! ${describeFinding(finding)}`);
  }

  console.log(
    `✓ Package clean (${scan.filesScanned} files scanned) — proceeding to deploy`,
  );

  const releaseSha = resolveGitHeadSha();
  const deployArgs = ["opennextjs-cloudflare", "deploy"];
  if (releaseSha) {
    deployArgs.push(`--message=releaseSha:${releaseSha}`);
    deployArgs.push(`--tag=git-${releaseSha}`);
    console.log(`> Annotating deployment with releaseSha ${releaseSha}`);
  } else {
    console.warn(
      "! Git HEAD SHA unavailable — deploying without message/tag annotation",
    );
  }

  run("npx", deployArgs);

  console.log("\nProduction deploy command finished.");
}

main();
