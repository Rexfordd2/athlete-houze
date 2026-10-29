#!/usr/bin/env tsx
/**
 * Upload a production Worker version without sending it traffic.
 *
 * `opennextjs-cloudflare upload` calls `wrangler versions upload`. Promotion
 * is a separate, approval-gated command.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  OPEN_NEXT_DIR,
  describeFinding,
  scanArtifactForForbiddenPaths,
  scrubForbiddenArtifactPaths,
} from "@/lib/deployment/artifact-guard";
import { resolveGitHeadSha } from "@/lib/deployment/release-sha";
import { ensureWorkerPreviewUrls, versionPreviewUrl } from "./cloudflare-preview-urls";

const VERSION_FILE = path.join(OPEN_NEXT_DIR, "worker-version.json");
const VERSION_ID = /Worker Version ID:\s*([0-9a-f-]{36})/i;
const PREVIEW_URL = /Version Preview URL:\s*(https:\/\/\S+)/i;

function outputOf(result: { stdout?: string | Buffer; stderr?: string | Buffer }): string {
  return `${result.stdout?.toString() ?? ""}\n${result.stderr?.toString() ?? ""}`;
}

async function main() {
  const githubRef = process.env.GITHUB_REF?.trim();
  const githubEvent = process.env.GITHUB_EVENT_NAME?.trim();
  if (
    (githubEvent === "workflow_dispatch" || githubEvent === "push") &&
    githubRef &&
    githubRef !== "refs/heads/main"
  ) {
    console.error(
      `✗ Refusing production upload: ${githubEvent} is not on main (${githubRef}).`,
    );
    process.exit(1);
  }

  const artifactRoot = path.join(process.cwd(), OPEN_NEXT_DIR);
  const removed = scrubForbiddenArtifactPaths(artifactRoot);
  if (removed.length > 0) {
    console.warn(
      `! Scrubbed ${removed.length} forbidden path(s) from ${OPEN_NEXT_DIR} before upload.`,
    );
  }
  const scan = scanArtifactForForbiddenPaths(artifactRoot);
  if (scan.forbidden.length > 0) {
    console.error("✗ Refusing upload: forbidden content present in the package");
    for (const finding of scan.forbidden) console.error(`  ${describeFinding(finding)}`);
    process.exit(1);
  }
  console.log(`✓ Package clean (${scan.filesScanned} files scanned) — uploading without traffic`);

  const subdomain = await ensureWorkerPreviewUrls("athlete-houze");
  const releaseSha = resolveGitHeadSha();
  const args = ["opennextjs-cloudflare", "upload"];
  if (releaseSha) {
    args.push(`--message=releaseSha:${releaseSha}`);
    args.push(`--tag=git-${releaseSha}`);
    console.log(`> Annotating version with releaseSha ${releaseSha}`);
  }

  const result = spawnSync("npx", args, {
    encoding: "utf8",
    shell: process.platform === "win32",
    env: process.env,
  });
  process.stdout.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");
  if (result.status !== 0) process.exit(result.status ?? 1);

  const combined = outputOf(result);
  const versionId = combined.match(VERSION_ID)?.[1];
  if (!versionId) {
    console.error("✗ Upload finished without a Worker Version ID. Traffic was not changed.");
    process.exit(1);
  }
  const versionUrl =
    combined.match(PREVIEW_URL)?.[1] ??
    (subdomain.preview_url_suffix
      ? versionPreviewUrl(versionId, subdomain.preview_url_suffix)
      : "");
  if (!versionUrl) {
    console.error("✗ Upload did not produce a Version Preview URL. Traffic was not changed.");
    process.exit(1);
  }

  mkdirSync(artifactRoot, { recursive: true });
  writeFileSync(
    VERSION_FILE,
    JSON.stringify(
      {
        versionId,
        versionUrl,
        releaseSha,
        versionSmokePassed: false,
      },
      null,
      2,
    ),
  );
  console.log(`\nUploaded Worker version ${versionId}`);
  console.log(`Version URL ${versionUrl}`);
  console.log("Production traffic was not changed.");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
