#!/usr/bin/env tsx
/**
 * Send an already-smoked Worker version to 100% of production traffic.
 * The rollback target is the live version, which must equal
 * CONFIRMED_ROLLBACK_VERSION_ID. A failed post-promotion smoke restores it.
 * It does not roll back the database.
 */
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { OPEN_NEXT_DIR } from "@/lib/deployment/artifact-guard";
import {
  assertApprovedReleaseSha,
  assertPromotionAllowed,
  rollbackVersionId,
} from "@/lib/deployment/worker-promotion";
import { readLiveWorkerVersions } from "./cloudflare-deployment-status";

const VERSION_FILE = path.join(process.cwd(), OPEN_NEXT_DIR, "worker-version.json");

function run(args: string[]) {
  console.log(`\n> npx ${args.join(" ")}`);
  const result = spawnSync("npx", args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });
  if (result.status !== 0) {
    throw new Error(`${args.join(" ")} exited ${result.status ?? 1}`);
  }
}

function main() {
  const record = JSON.parse(readFileSync(VERSION_FILE, "utf8")) as {
    versionId?: string;
    versionSmokePassed?: boolean;
    releaseSha?: string;
  };
  assertPromotionAllowed({
    promoteApproved: process.env.PROMOTE_APPROVED,
    versionSmokePassed: record.versionSmokePassed === true,
    versionId: record.versionId,
  });

  assertApprovedReleaseSha({
    approvedSha: process.env.APPROVED_RELEASE_SHA,
    checkedOutSha: record.releaseSha,
  });

  const rollbackTo = rollbackVersionId({
    live: readLiveWorkerVersions(),
    confirmedVersionId: process.env.CONFIRMED_ROLLBACK_VERSION_ID,
  });
  if (rollbackTo === record.versionId) {
    console.log(`Version ${record.versionId} already receives production traffic.`);
    return;
  }
  console.log(`Rollback target confirmed live: ${rollbackTo}`);

  try {
    run([
      "wrangler",
      "versions",
      "deploy",
      "--name",
      "athlete-houze",
      "--version-id",
      record.versionId!,
      "--percentage",
      "100",
      "--yes",
      `--message=promote releaseSha:${record.releaseSha ?? "unknown"}`,
    ]);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error("Promotion command failed before traffic confirmation. Restoring the rollback target.");
    run([
      "wrangler",
      "versions",
      "deploy",
      "--name",
      "athlete-houze",
      "--version-id",
      rollbackTo,
      "--percentage",
      "100",
      "--yes",
      "--message=restore previous Worker after failed promotion",
    ]);
    process.exit(1);
  }

  const smoke = spawnSync("npx", ["tsx", "scripts/smoke-staged-worker.ts"], {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      SMOKE_BASE_URL: "https://athletehouze.com",
      EXPECTED_RELEASE_SHA: process.env.EXPECTED_RELEASE_SHA ?? record.releaseSha ?? "",
    },
  });
  if (smoke.status === 0) {
    console.log(`Promoted ${record.versionId} to production traffic.`);
    return;
  }

  console.error("Post-promotion smoke failed. Restoring the previous Worker version.");
  run([
    "wrangler",
    "versions",
    "deploy",
    "--name",
    "athlete-houze",
    "--version-id",
    rollbackTo,
    "--percentage",
    "100",
    "--yes",
    "--message=restore previous Worker after failed production smoke",
  ]);
  process.exit(1);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
