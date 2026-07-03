#!/usr/bin/env tsx
import "dotenv/config";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

import { db } from "@/db/client";
import {
  getDeploymentReadiness,
  redactStringForLogs,
  runDeploymentSmokeChecks,
} from "@/lib/deployment";

async function main() {
  console.log("Deployment smoke test starting...\n");

  const readiness = getDeploymentReadiness();
  console.log(`Environment: ${readiness.environmentMode}`);
  console.log(`DB configured: ${readiness.dbConfigured}`);
  console.log(`Demo mutations: ${readiness.demoMutationsEnabled}`);
  console.log(`Demo reset: ${readiness.demoResetEnabled}\n`);

  const smoke = await runDeploymentSmokeChecks(
    readiness.dbConfigured ? db : undefined,
  );

  for (const check of smoke.checks) {
    const icon =
      check.status === "pass"
        ? "✓"
        : check.status === "fail"
          ? "✗"
          : check.status === "warn"
            ? "!"
            : "-";
    const detail = check.detail ? `: ${redactStringForLogs(check.detail)}` : "";
    const timing =
      check.durationMs != null ? ` (${check.durationMs}ms)` : "";
    console.log(`${icon} ${check.label}${timing}${detail}`);
  }

  console.log(
    `\nSummary: ${smoke.passed} pass · ${smoke.failed} fail · ${smoke.warnings} warn · ${smoke.skipped} skip`,
  );

  if (smoke.blockers.length > 0) {
    console.error("\nBlockers:");
    for (const blocker of smoke.blockers) {
      console.error(`  - ${redactStringForLogs(blocker)}`);
    }
  }

  if (smoke.warningsList.length > 0) {
    console.warn("\nWarnings:");
    for (const warning of smoke.warningsList) {
      console.warn(`  - ${redactStringForLogs(warning)}`);
    }
  }

  const output = JSON.stringify({ readiness, smoke });
  if (/postgres(?:ql)?:\/\//i.test(output) || /\bsk-[a-zA-Z0-9]{10,}\b/.test(output)) {
    console.error("\n✗ Smoke output contains secret-like values");
    process.exit(1);
  }

  console.log(`\nDeployment smoke test complete. Failures: ${smoke.failed}`);
  process.exit(smoke.failed > 0 || smoke.blockers.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(redactStringForLogs(err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
