#!/usr/bin/env tsx
import "dotenv/config";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

if (process.argv.includes("--live")) {
  process.env.LIVE_RECRUITING_ENGINE_QA = "true";
}

import { redactStringForLogs } from "@/lib/deployment";
import {
  EXTERNAL_DEMO_ROUTES,
  fetchAndCheckExternalRoute,
  runPublicProofSafetyCheck,
  runRecruitingBoardExternalQa,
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
    console.error("  Example: SITE_URL=https://athletehouze.com npm run external:qa");
    console.error("  PowerShell: $env:SITE_URL=\"https://athletehouze.com\"; npm run external:qa");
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

  function reportRouteResult(label: string, result: Awaited<ReturnType<typeof fetchAndCheckExternalRoute>>) {
    if (result.passed) {
      const statusLabel = result.status ?? "n/a";
      console.log(`✓ ${label} (${result.path}) — ${statusLabel}`);
      if (result.warnings.length > 0) {
        for (const warning of result.warnings) {
          console.warn(`  ⚠ ${redactStringForLogs(warning)}`);
        }
      }
      return;
    }

    console.error(`✗ ${label} (${result.path})`);
    for (const blocker of result.blockers) {
      console.error(`  ✗ ${redactStringForLogs(blocker)}`);
      allBlockers.push(blocker);
    }
    failed++;
  }

  for (const route of EXTERNAL_DEMO_ROUTES) {
    reportRouteResult(route.label, await fetchAndCheckExternalRoute(siteUrl, route.path));
  }

  console.log("\nRecruiting Board Builder QA...\n");
  const recruitingResults = await runRecruitingBoardExternalQa(siteUrl);
  for (const result of recruitingResults) {
    const label =
      result.path === "/api/recruiting-board/dev-seed"
        ? "Recruiting board dev seed"
        : result.path.startsWith("/dashboard/recruiting-board/review/")
          ? "Recruiting board coach review"
          : result.path.startsWith("/api/recruiting-board/")
            ? "Recruiting board session API"
            : result.path.startsWith("engine-mode:")
              ? "Recruiting engine mode safety"
              : result.path.startsWith("live-recruiting-engine")
                ? "Live recruiting engine"
                : "Recruiting board route";
    reportRouteResult(label, result);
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
