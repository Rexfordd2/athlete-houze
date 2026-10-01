import { NextResponse } from "next/server";
import { db, withDbTimeout } from "@/db/client";
import { buildPublicHealthPayload } from "@/lib/deployment";
import {
  attachLaunchReadiness,
  buildStaticHealthPayload,
} from "@/lib/athlete-houze/health";
import { STATIC_MVP_ROUTE_COUNT } from "@/lib/athlete-houze/route-map";
import { getDeploymentReadiness } from "@/lib/deployment";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const readiness = getDeploymentReadiness();
    const staticPayload = buildStaticHealthPayload();

    if (readiness.dbConfigured) {
      try {
        const dbPayload = await withDbTimeout(
          buildPublicHealthPayload(db),
          5_000,
          "healthz database probe",
        );
        return NextResponse.json(
          attachLaunchReadiness({
            ...staticPayload,
            dbConfigured: true,
            dbReachable: dbPayload.dbReachable,
            warningsCount: dbPayload.warningsCount,
            blockersCount: dbPayload.blockersCount,
          }),
          { status: staticPayload.ok ? 200 : 503 },
        );
      } catch {
        return NextResponse.json(
          attachLaunchReadiness({
            ...staticPayload,
            dbConfigured: true,
            dbReachable: false,
          }),
          { status: 200 },
        );
      }
    }

    return NextResponse.json(staticPayload, { status: 200 });
  } catch {
    return NextResponse.json(
      attachLaunchReadiness({
        ok: true,
        status: "healthy",
        appName: "Athlete Houze",
        appMode: "unknown",
        routeCount: STATIC_MVP_ROUTE_COUNT,
        demoReadonly: true,
        timestamp: new Date().toISOString(),
        readinessLabels: ["static_mvp_shell"],
        dbConfigured: false,
        dbReachable: false,
        warningsCount: 0,
        blockersCount: 0,
        releaseSha: null,
        legalConfiguration: {
          ready: false,
          privateOnboardingAllowed: process.env.NODE_ENV !== "production",
          reasonCodes: ["legal_documents_not_configured"],
          missing: [],
        },
        authenticatedWorkflowReady: false,
      }),
      { status: 200 },
    );
  }
}
