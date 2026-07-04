#!/usr/bin/env tsx
import "dotenv/config";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

import { redactStringForLogs } from "@/lib/deployment";
import {
  EXTERNAL_DEMO_ROUTES,
  fetchAndCheckExternalRoute,
  runPublicProofSafetyCheck,
} from "@/lib/proof-package";

function normalizeSiteUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    return url.origin;
  } catch {
    return null;
  }
}

async function main() {
  console.log("External demo QA starting...\n");

  const siteUrl = normalizeSiteUrl(process.env.SITE_URL);
  if (!siteUrl) {
    console.error(
      "✗ SITE_URL is not configured. Set SITE_URL to the public demo URL before running external QA.",
    );
    console.error("  Example: SITE_URL=https://demo.example.com npm run external:qa");
    process.exit(1);
  }

  console.log(`Target: ${siteUrl}\n`);

  let failed = 0;
  const allBlockers: string[] = [];

  const proofSafety = runPublicProofSafetyCheck();
  if (proofSafety.status === "pass") {
    console.log("✓ Public proof safety check passed");
  } else {
    for (const blocker of proofSafety.blockers) {
      console.error(`✗ Proof safety: ${redactStringForLogs(blocker)}`);
      allBlockers.push(blocker);
      failed++;
    }
    for (const warning of proofSafety.warnings) {
      console.warn(`⚠ Proof safety: ${redactStringForLogs(warning)}`);
    }
  }

  for (const route of EXTERNAL_DEMO_ROUTES) {
    const result = await fetchAndCheckExternalRoute(siteUrl, route.path);

    if (result.passed) {
      const statusLabel = result.status ?? "n/a";
      console.log(`✓ ${route.label} (${route.path}) — ${statusLabel}`);
      if (result.warnings.length > 0) {
        for (const warning of result.warnings) {
          console.warn(`  ⚠ ${redactStringForLogs(warning)}`);
        }
      }
    } else {
      console.error(`✗ ${route.label} (${route.path})`);
      for (const blocker of result.blockers) {
        console.error(`  ✗ ${redactStringForLogs(blocker)}`);
        allBlockers.push(blocker);
      }
      failed++;
    }
  }

  console.log(`\nExternal demo QA complete. Failures: ${failed}`);
  if (allBlockers.length > 0) {
    console.error("\nBlockers:");
    for (const blocker of allBlockers) {
      console.error(`  - ${redactStringForLogs(blocker)}`);
    }
  }

  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(
    redactStringForLogs(err instanceof Error ? err.message : String(err)),
  );
  process.exit(1);
});
