import { NextResponse } from "next/server";
import { db } from "@/db/client";
import {
  assembleAthleteIntelligence,
  diagnosticsAllowedForScope,
  projectIntelligenceForRole,
  recordIntelligenceMetric,
  stakeholderRoleForRelationship,
} from "@/lib/intelligence-spine";
import {
  ownershipErrorResponse,
  requireApiAthleteRead,
} from "@/lib/auth/api-guards";
import {
  isMissingSchemaError,
  SchemaNotReadyError,
} from "@/lib/db/schema-readiness";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ athleteId: string }> };

/**
 * GET /api/athletes/<athleteId>/intelligence
 * Clerk-authenticated, ownership-scoped intelligence bundle.
 *
 * The viewer role comes from the caller's stored relationship to the athlete,
 * never from `?role=`, and every projection in the bundle is filtered for that
 * role before serialization.
 *
 * Authorization failures (missing / inaccessible athlete) map to existence-hiding
 * 404 via ownershipErrorResponse. Assembly failures after a successful auth check
 * remain controlled 500s/503s and must not be collapsed into 404.
 */
export async function GET(_request: Request, context: RouteContext) {
  const { athleteId } = await context.params;

  let access: Awaited<ReturnType<typeof requireApiAthleteRead>>;
  try {
    access = await requireApiAthleteRead(athleteId, "journey");
  } catch (error) {
    recordIntelligenceMetric("authorization_denials");
    return ownershipErrorResponse(error);
  }

  const viewerRole = stakeholderRoleForRelationship(
    access.relationship.relationshipType,
  );
  const includeDiagnostics = diagnosticsAllowedForScope(access.effectiveScope.read);

  try {
    const bundle = await assembleAthleteIntelligence(db, {
      athleteId,
      viewerRole,
      persist: false,
    });
    return NextResponse.json(
      projectIntelligenceForRole({ bundle, viewerRole, includeDiagnostics }),
    );
  } catch (error) {
    if (error instanceof SchemaNotReadyError || isMissingSchemaError(error)) {
      return NextResponse.json(
        { error: "Service is not fully configured yet", code: "SCHEMA_NOT_READY" },
        { status: 503, headers: { "Retry-After": "60" } },
      );
    }
    return NextResponse.json(
      { error: "Failed to assemble intelligence" },
      { status: 500 },
    );
  }
}
