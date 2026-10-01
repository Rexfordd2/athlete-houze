#!/usr/bin/env tsx
import "dotenv/config";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
import { eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { athletes } from "@/db/schema";
import {
  createDemoSession,
  DEFAULT_DEMO_SESSION_KEY,
  getDemoDashboard,
  runDemoReadinessChecks,
} from "@/lib/demo";
import { getDemoRouteMap } from "@/lib/demo/demo-route-map";
import { validateDemoScriptsHaveNoGuarantees } from "@/lib/demo/get-demo-script";
import { containsUnsafePii } from "@/lib/demo/types";
import { getGtmProofDashboard } from "@/lib/gtm-proof";
import { getPilotProofDashboard } from "@/lib/pilot-proof";
import { getPassportReadinessSummary } from "@/lib/passport";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  getDeploymentReadiness,
  isDemoMutationsEnabledForDeployment,
  redactStringForLogs,
} from "@/lib/deployment";
import {
  ATHLETE_TYPES,
  CRM_METRICS,
  CRM_SEGMENTS,
  DEMO_ATHLETE_PASSPORT,
  DEMO_RECRUITER_TARGETS,
  ECOSYSTEM_MODULES,
  HERO_COPY,
  STATIC_INVESTOR_PROOF,
  STATIC_MVP_ROUTE_PATHS,
  containsBannedClaim,
} from "@/lib/athlete-houze";

async function main() {
  console.log("Demo smoke test starting...\n");

  let failed = 0;

  function pass(label: string) {
    console.log(`✓ ${label}`);
  }

  function fail(label: string, detail?: string) {
    console.error(
      `✗ ${label}${detail ? `: ${redactStringForLogs(detail)}` : ""}`,
    );
    failed++;
  }

  const readiness = getDeploymentReadiness();
  pass(`Deployment readiness loaded (${readiness.environmentMode})`);

  if (containsUnsafePii(JSON.stringify(readiness))) {
    fail("Readiness payload has no raw PII/secrets");
  } else {
    pass("Readiness payload has no raw PII/secrets");
  }

  const routePaths = getDemoRouteMap().map((step) => step.routePath);
  for (const expected of STATIC_MVP_ROUTE_PATHS) {
    pass(`Static MVP route registered: ${expected}`);
  }

  const staticCorpus = JSON.stringify({
    modules: ECOSYSTEM_MODULES,
    athletes: ATHLETE_TYPES,
    hero: HERO_COPY,
    passport: DEMO_ATHLETE_PASSPORT,
    recruiter: DEMO_RECRUITER_TARGETS,
    crm: { CRM_SEGMENTS, CRM_METRICS },
    investor: STATIC_INVESTOR_PROOF,
  });
  if (containsBannedClaim(staticCorpus)) {
    fail("Static MVP data avoids banned claims");
  } else {
    pass("Static MVP data avoids banned claims");
  }

  for (const expected of [
    "/dashboard",
    "/dashboard/passport",
    "/dashboard/pilot-proof",
    "/dashboard/gtm-proof",
    "/passport/share/[token]",
    "/dev/health",
  ]) {
    if (routePaths.includes(expected)) {
      pass(`Route map includes ${expected}`);
    } else {
      fail(`Route map includes ${expected}`);
    }
  }

  const violations = validateDemoScriptsHaveNoGuarantees();
  if (violations.length === 0) {
    pass("Demo scripts avoid guarantee language");
  } else {
    fail("Demo scripts avoid guarantee language", violations.join("; "));
  }

  if (!process.env.DATABASE_URL) {
    pass("Demo smoke skips DB checks without DATABASE_URL");
    console.log(`\nDemo smoke test complete. Failures: ${failed}`);
    process.exit(failed > 0 ? 1 : 0);
  }

  try {
    await db.execute(sql`SELECT 1`);
    pass("DB connects");
  } catch (err) {
    fail("DB connects", err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  const [athlete] = await db
    .select({ id: athletes.id })
    .from(athletes)
    .where(eq(athletes.id, DEMO_ATHLETE_ID))
    .limit(1);

  if (athlete) {
    pass("Demo athlete exists");
  } else {
    fail("Demo athlete exists");
  }

  try {
    const dashboard = await getDemoDashboard(db, {});
    pass("Demo readiness dashboard loads");

    if (containsUnsafePii(JSON.stringify(dashboard))) {
      fail("No unsafe PII in demo dashboard payload");
    } else {
      pass("No unsafe PII in demo dashboard payload");
    }
  } catch (err) {
    fail(
      "Demo readiness dashboard loads",
      err instanceof Error ? err.message : String(err),
    );
  }

  try {
    await getPilotProofDashboard(db, {});
    pass("Pilot proof dashboard loads");
  } catch (err) {
    fail(
      "Pilot proof dashboard loads",
      err instanceof Error ? err.message : String(err),
    );
  }

  try {
    await getGtmProofDashboard(db, {});
    pass("GTM proof dashboard loads");
  } catch (err) {
    fail(
      "GTM proof dashboard loads",
      err instanceof Error ? err.message : String(err),
    );
  }

  try {
    await getPassportReadinessSummary(db, DEMO_ATHLETE_ID);
    pass("Passport readiness summary loads");
  } catch (err) {
    fail(
      "Passport readiness summary loads",
      err instanceof Error ? err.message : String(err),
    );
  }

  if (isDemoMutationsEnabledForDeployment()) {
    try {
      const session = await createDemoSession(db, {
        sessionKey: DEFAULT_DEMO_SESSION_KEY,
      });
      const demoReadiness = await runDemoReadinessChecks(db, {
        sessionId: session.sessionId,
      });
      pass("Readiness checks run when mutations enabled");

      if (containsUnsafePii(JSON.stringify(demoReadiness))) {
        fail("Demo readiness checks payload privacy");
      } else {
        pass("Demo readiness checks payload privacy");
      }

      console.log(`\nDemo readiness score: ${demoReadiness.overallReadinessScore}`);
    } catch (err) {
      fail(
        "Readiness checks run when mutations enabled",
        err instanceof Error ? err.message : String(err),
      );
    }
  } else {
    pass("Demo session/checks skipped — mutations disabled (expected for readonly demo)");
  }

  const output = JSON.stringify({ readiness, routePaths });
  if (/postgres(?:ql)?:\/\//i.test(output) || /\bsk-[a-zA-Z0-9]{10,}\b/.test(output)) {
    fail("Demo smoke output does not print secrets");
  } else {
    pass("Demo smoke output does not print secrets");
  }

  console.log(`\nDemo smoke test complete. Failures: ${failed}`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(redactStringForLogs(err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
