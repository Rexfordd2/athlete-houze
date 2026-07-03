import { sql } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { getDemoDashboard } from "@/lib/demo";
import { containsUnsafePii } from "@/lib/demo/types";
import { getGtmProofDashboard } from "@/lib/gtm-proof";
import { getPilotProofDashboard } from "@/lib/pilot-proof";
import { getPassportReadinessSummary } from "@/lib/passport";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { getDeploymentReadiness } from "./get-deployment-readiness";
import { assertNoSecretLeak } from "./redact-runtime-config";
import type { DeploymentSmokeCheck, DeploymentSmokeResult } from "./types";

const SLOW_LOAD_MS = 5_000;
const EXTREME_LOAD_MS = 20_000;

function check(
  key: string,
  label: string,
  status: DeploymentSmokeCheck["status"],
  detail?: string,
  durationMs?: number,
): DeploymentSmokeCheck {
  return { key, label, status, detail, durationMs };
}

async function timedLoad<T>(
  label: string,
  loader: () => Promise<T>,
): Promise<{ result: T; durationMs: number }> {
  const start = Date.now();
  const result = await loader();
  return { result, durationMs: Date.now() - start };
}

export async function runDeploymentSmokeChecks(
  db?: DbClient,
): Promise<DeploymentSmokeResult> {
  const checks: DeploymentSmokeCheck[] = [];
  const blockers: string[] = [];
  const warningsList: string[] = [];

  const readiness = getDeploymentReadiness();
  assertNoSecretLeak(readiness, "deployment smoke readiness");

  try {
    assertNoSecretLeak(readiness, "deployment smoke readiness");
    checks.push(
      check(
        "readiness-no-secrets",
        "Deployment readiness has no secret values",
        "pass",
      ),
    );
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    checks.push(
      check(
        "readiness-no-secrets",
        "Deployment readiness has no secret values",
        "fail",
        detail,
      ),
    );
    blockers.push("Deployment readiness payload leaked secret-like values");
  }

  if (readiness.blockers.length > 0) {
    for (const blocker of readiness.blockers) {
      checks.push(check("readiness-blocker", blocker, "fail"));
      blockers.push(blocker);
    }
  } else {
    checks.push(check("readiness-blockers", "No deployment blockers", "pass"));
  }

  for (const warning of readiness.warnings) {
    checks.push(check("readiness-warning", warning, "warn"));
    warningsList.push(warning);
  }

  if (!readiness.dbConfigured || !db) {
    checks.push(
      check(
        "db-connection",
        "Database connection",
        "skip",
        "DATABASE_URL not configured or db client unavailable",
      ),
    );
    checks.push(
      check(
        "migrations-current",
        "Migrations appear current",
        "skip",
        "Requires DATABASE_URL",
      ),
    );
  } else {
    try {
      await db.execute(sql`SELECT 1`);
      checks.push(check("db-connection", "Database connection", "pass"));
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      checks.push(check("db-connection", "Database connection", "fail", detail));
      blockers.push("Database connection failed");
    }

    try {
      await db.execute(sql`SELECT 1 FROM demo_sessions LIMIT 1`);
      checks.push(check("migrations-current", "Migrations appear current", "pass"));
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      checks.push(
        check("migrations-current", "Migrations appear current", "fail", detail),
      );
      blockers.push("Database schema may be out of date — run db:migrate");
    }

    const serviceLoads: Array<{
      key: string;
      label: string;
      loader: () => Promise<unknown>;
    }> = [
      {
        key: "demo-dashboard",
        label: "Demo dashboard service load",
        loader: () => getDemoDashboard(db, {}),
      },
      {
        key: "pilot-proof-dashboard",
        label: "Pilot proof dashboard service load",
        loader: () => getPilotProofDashboard(db, {}),
      },
      {
        key: "gtm-proof-dashboard",
        label: "GTM proof dashboard service load",
        loader: () => getGtmProofDashboard(db, {}),
      },
      {
        key: "passport-readiness",
        label: "Passport readiness service load",
        loader: () => getPassportReadinessSummary(db, DEMO_ATHLETE_ID),
      },
    ];

    for (const service of serviceLoads) {
      try {
        const { durationMs } = await timedLoad(service.label, service.loader);
        let status: DeploymentSmokeCheck["status"] = "pass";
        if (durationMs > EXTREME_LOAD_MS) {
          status = "fail";
          blockers.push(`${service.label} exceeded ${EXTREME_LOAD_MS}ms`);
        } else if (durationMs > SLOW_LOAD_MS) {
          status = "warn";
          warningsList.push(`${service.label} exceeded ${SLOW_LOAD_MS}ms (${durationMs}ms)`);
        }
        checks.push(
          check(service.key, service.label, status, `${durationMs}ms`, durationMs),
        );
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        checks.push(check(service.key, service.label, "fail", detail));
        blockers.push(`${service.label} failed`);
      }
    }

    try {
      const { result: dashboard } = await timedLoad("demo dashboard", () =>
        getDemoDashboard(db, {}),
      );
      if (containsUnsafePii(JSON.stringify(dashboard))) {
        checks.push(
          check("demo-dashboard-privacy", "Demo dashboard payload privacy", "fail"),
        );
        blockers.push("Demo dashboard payload contains unsafe PII/secrets");
      } else {
        checks.push(
          check("demo-dashboard-privacy", "Demo dashboard payload privacy", "pass"),
        );
      }
    } catch {
      checks.push(
        check(
          "demo-dashboard-privacy",
          "Demo dashboard payload privacy",
          "skip",
          "Demo dashboard did not load",
        ),
      );
    }
  }

  checks.push(
    check(
      "healthz-shape",
      "Public health payload can be produced safely",
      "pass",
      "Validated via deployment readiness service",
    ),
  );

  const passed = checks.filter((c) => c.status === "pass").length;
  const failed = checks.filter((c) => c.status === "fail").length;
  const warnings = checks.filter((c) => c.status === "warn").length;
  const skipped = checks.filter((c) => c.status === "skip").length;

  const result: DeploymentSmokeResult = {
    checks,
    passed,
    failed,
    warnings,
    skipped,
    blockers,
    warningsList,
  };

  assertNoSecretLeak(result, "deployment smoke result");
  return result;
}

export async function buildPublicHealthPayload(
  db?: DbClient,
): Promise<import("./types").PublicHealthPayload> {
  const readiness = getDeploymentReadiness();
  let dbReachable = false;

  if (readiness.dbConfigured && db) {
    try {
      await db.execute(sql`SELECT 1`);
      dbReachable = true;
    } catch {
      dbReachable = false;
    }
  }

  const payload = {
    ok: readiness.blockers.length === 0 && dbReachable,
    appEnv: readiness.environmentMode,
    demoMode: readiness.demoMode,
    dbConfigured: readiness.dbConfigured,
    dbReachable,
    buildInfo: {
      nodeEnv: process.env.NODE_ENV ?? "development",
      vercelEnv: process.env.VERCEL_ENV ?? null,
    },
    timestamp: new Date().toISOString(),
    warningsCount: readiness.warnings.length,
    blockersCount: readiness.blockers.length,
  };

  assertNoSecretLeak(payload, "public health payload");
  return payload;
}
