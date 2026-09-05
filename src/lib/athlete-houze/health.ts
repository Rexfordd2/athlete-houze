import { getDeploymentReadiness } from "@/lib/deployment";
import { BAKED_RELEASE_SHA } from "@/lib/deployment/release-marker.generated";
import { resolveReleaseSha } from "@/lib/deployment/release-sha";
import type { PublicHealthSafe } from "./types";
import { STATIC_MVP_ROUTE_COUNT } from "./route-map";
import { toLegalConfigurationHealthView } from "@/lib/privacy/policy-configuration";
import { authenticatedWorkflowReadyFromEnvironment } from "@/lib/deployment/authenticated-workflow-ready";

export function buildStaticHealthPayload(): PublicHealthSafe {
  const readiness = getDeploymentReadiness();
  const demoReadonly =
    process.env.APP_ENV === "demo_readonly" ||
    process.env.APP_ENV === "preview" ||
    process.env.APP_ENV === "preview_readonly" ||
    !readiness.demoMutationsEnabled;

  return {
    ok: true,
    status: "healthy",
    appName: "Athlete Houze",
    appMode: readiness.environmentMode,
    routeCount: STATIC_MVP_ROUTE_COUNT,
    demoReadonly,
    timestamp: new Date().toISOString(),
    readinessLabels: [
      "static_mvp_shell",
      readiness.dbConfigured ? "db_configured" : "db_optional_for_public_routes",
      demoReadonly ? "demo_readonly" : "demo_mutations_possible",
    ],
    dbConfigured: readiness.dbConfigured,
    dbReachable: false,
    warningsCount: readiness.warnings.length,
    blockersCount: readiness.dbConfigured ? readiness.blockers.length : 0,
    releaseSha: resolveReleaseSha({ baked: BAKED_RELEASE_SHA }),
    legalConfiguration: toLegalConfigurationHealthView(),
    authenticatedWorkflowReady: authenticatedWorkflowReadyFromEnvironment(),
  };
}
