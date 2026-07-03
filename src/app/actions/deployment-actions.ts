"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import {
  assertDemoMutationAllowed,
  redactProductionError,
} from "@/lib/dev/mvp-guards";
import { prepareDemo } from "@/lib/demo";
import {
  getDeploymentReadiness,
  runDeploymentSmokeChecks,
} from "@/lib/deployment";
import { containsUnsafePii } from "@/lib/demo/types";
import {
  createDemoSession,
  DEFAULT_DEMO_SESSION_KEY,
  getDemoDashboard,
  runDemoReadinessChecks,
} from "@/lib/demo";
import { getDemoRouteMap } from "@/lib/demo/demo-route-map";

function revalidateDeployment() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/deployment");
  revalidatePath("/dashboard/demo");
}

export async function runDeploymentSmokeChecksAction() {
  try {
    const readiness = getDeploymentReadiness();
    const smoke = await runDeploymentSmokeChecks(
      readiness.dbConfigured ? db : undefined,
    );
    revalidateDeployment();
    return { success: true as const, readiness, smoke };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Deployment smoke checks failed"),
    };
  }
}

export async function runDemoSmokeChecksAction() {
  try {
    const readiness = getDeploymentReadiness();
    const dashboard = readiness.dbConfigured
      ? await getDemoDashboard(db, {})
      : null;
    const routePaths = getDemoRouteMap().map((step) => step.routePath);

    const checks: Array<{ key: string; status: "pass" | "fail"; detail?: string }> =
      [];

    if (dashboard && containsUnsafePii(JSON.stringify(dashboard))) {
      checks.push({
        key: "demo-payload-privacy",
        status: "fail",
        detail: "Demo dashboard payload contains unsafe PII/secrets",
      });
    } else {
      checks.push({ key: "demo-payload-privacy", status: "pass" });
    }

    for (const expected of [
      "/dashboard",
      "/dashboard/passport",
      "/dashboard/pilot-proof",
      "/dashboard/gtm-proof",
      "/passport/share/[token]",
      "/dev/health",
    ]) {
      checks.push({
        key: `route-${expected}`,
        status: routePaths.includes(expected) ? "pass" : "fail",
        detail: routePaths.includes(expected) ? undefined : "Missing from route map",
      });
    }

    let readinessResult = null;
    if (readiness.demoMutationsEnabled && readiness.dbConfigured) {
      const session = await createDemoSession(db, {
        sessionKey: DEFAULT_DEMO_SESSION_KEY,
      });
      readinessResult = await runDemoReadinessChecks(db, {
        sessionId: session.sessionId,
      });
    }

    revalidateDeployment();
    return {
      success: true as const,
      readiness,
      checks,
      demoReadiness: readinessResult,
    };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Demo smoke checks failed"),
    };
  }
}

export async function prepareDeployableDemoAction() {
  try {
    assertDemoMutationAllowed();
    const result = await prepareDemo(db);
    revalidateDeployment();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Prepare deployable demo failed"),
    };
  }
}
