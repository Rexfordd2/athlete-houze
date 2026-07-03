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
import { containsUnsafePii } from "@/lib/demo/types";
import { getGtmProofDashboard } from "@/lib/gtm-proof";
import { getPilotProofDashboard } from "@/lib/pilot-proof";
import { getPassportReadinessSummary } from "@/lib/passport";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

async function main() {
  console.log("Demo smoke test starting...\n");

  let failed = 0;

  function pass(label: string) {
    console.log(`✓ ${label}`);
  }

  function fail(label: string, detail?: string) {
    console.error(`✗ ${label}${detail ? `: ${detail}` : ""}`);
    failed++;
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

    const routes = dashboard.routeMap.map((s) => s.routePath);
    for (const expected of [
      "/dashboard",
      "/dashboard/passport",
      "/dashboard/pilot-proof",
      "/dashboard/gtm-proof",
      "/passport/share/[token]",
      "/dev/health",
    ]) {
      if (routes.includes(expected)) {
        pass(`Route map includes ${expected}`);
      } else {
        fail(`Route map includes ${expected}`);
      }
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

  try {
    const session = await createDemoSession(db, {
      sessionKey: DEFAULT_DEMO_SESSION_KEY,
    });
    const readiness = await runDemoReadinessChecks(db, {
      sessionId: session.sessionId,
    });
    pass("Readiness checks run");

    if (readiness.blockingFailures.length > 0) {
      console.warn(
        `  Note: ${readiness.blockingFailures.length} blocking failure(s) — seed data may be incomplete`,
      );
    } else {
      pass("No readiness blockers");
    }

    console.log(`\nDemo readiness score: ${readiness.overallReadinessScore}`);
  } catch (err) {
    fail(
      "Readiness checks run",
      err instanceof Error ? err.message : String(err),
    );
  }

  console.log(`\nDemo smoke test complete. Failures: ${failed}`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
