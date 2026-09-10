#!/usr/bin/env tsx
/**
 * Run a child command with `.env.preview.local` loaded (override=true).
 * The file is optional when settings are already supplied by the environment.
 * Required Clerk public variables and the existing predeploy gates still apply.
 * Does not print env values. Preserves child exit codes and signals.
 *
 * Usage:
 *   tsx scripts/run-with-preview-env.ts -- <command> [...args]
 *   tsx scripts/run-with-preview-env.ts --verify-only
 */
import { spawnSync } from "node:child_process";
import {
  clerkSecretKeyNotRequiredForPreviewBuild,
  loadPreviewEnv,
  previewClerkPublicEnvReady,
  validatePreviewClerkPublicEnv,
} from "@/lib/deployment/load-preview-env";
import { summarizeChecks } from "@/lib/deployment/preview-environment";

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function main() {
  const argv = process.argv.slice(2);
  const verifyOnly = argv[0] === "--verify-only";
  const rest = verifyOnly
    ? []
    : argv[0] === "--"
      ? argv.slice(1)
      : argv;

  const loaded = loadPreviewEnv({ override: true });
  console.log(loaded.loaded
    ? `> Loaded preview env from ${loaded.path} (values not printed)`
    : "> No .env.preview.local file; checking supplied environment settings (values not printed)");

  const clerkChecks = [
    ...validatePreviewClerkPublicEnv(process.env),
    clerkSecretKeyNotRequiredForPreviewBuild(),
  ];
  for (const check of clerkChecks) {
    const icon = check.status === "pass" ? "✓" : "✗";
    console.log(`${icon} ${check.key}: ${check.detail}`);
  }

  const summary = summarizeChecks(clerkChecks);
  if (summary.failed > 0 || !previewClerkPublicEnvReady(process.env)) {
    fail(
      "Preview Clerk public variables missing (presence-only check). See details above.",
    );
  }

  if (verifyOnly) {
    console.log("✓ Preview Clerk public variables present (presence-only).");
    process.exit(0);
  }

  if (rest.length === 0) {
    fail("No command provided. Usage: run-with-preview-env.ts -- <cmd> [...args]");
  }

  const [command, ...args] = rest;
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });

  if (result.signal) {
    console.error(`✗ Child terminated by signal ${result.signal}`);
    process.exit(1);
  }
  process.exit(result.status ?? 1);
}

main();
