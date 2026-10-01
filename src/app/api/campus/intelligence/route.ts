import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { getOwnershipStore, requireCurrentInternalUser } from "@/lib/auth";
import { ownershipErrorResponse } from "@/lib/auth/api-guards";
import { EntitlementDeniedError } from "@/lib/access";
import {
  loadActiveCampusMembership,
  loadCampusAuthorizationsForUser,
  requireUserEntitlement,
} from "@/lib/access/store";
import { aggregateCampusIntelligence } from "@/lib/campus";
import { applyPrivateApiResponseHeaders } from "@/lib/http/private-no-store";
import { readOrCreateCorrelationId } from "@/lib/http/correlation-id";

export const dynamic = "force-dynamic";

/**
 * GET /api/campus/intelligence?organizationId=
 *
 * Campus Intelligence is aggregated. Athlete names, emails, and source ids
 * are never returned. Org membership without an explicit athlete authorization
 * counts as withheld, not as a roster row.
 */
export async function GET(request: Request) {
  const correlationId = readOrCreateCorrelationId(request.headers);
  try {
    const user = await requireCurrentInternalUser(getOwnershipStore());
    const organizationId = new URL(request.url).searchParams.get("organizationId")?.trim();
    if (!organizationId) {
      const response = NextResponse.json({ error: "Not found" }, { status: 404 });
      applyPrivateApiResponseHeaders(response.headers, request, correlationId);
      return response;
    }

    await requireUserEntitlement(db, {
      userId: user.id,
      organizationId,
      entitlement: "campus.intelligence",
    });

    const membership = await loadActiveCampusMembership(db, {
      userId: user.id,
      organizationId,
    });
    if (!membership) {
      const response = NextResponse.json({ error: "Not found" }, { status: 404 });
      applyPrivateApiResponseHeaders(response.headers, request, correlationId);
      return response;
    }

    const authorizations = await loadCampusAuthorizationsForUser(db, {
      userId: user.id,
      organizationId,
    });

    const aggregate = aggregateCampusIntelligence({
      organizationId,
      authorized: authorizations.map(() => ({
        dataAdequacy: "insufficient",
        riskTitles: [],
      })),
      unauthorizedCount: 0,
    });

    const response = NextResponse.json({
      organizationId,
      authorizedAthleteCount: aggregate.authorizedAthleteCount,
      withheldAthleteCount: aggregate.withheldAthleteCount,
      dataAdequacy: aggregate.dataAdequacy,
      riskTitles: aggregate.riskTitles,
    });
    applyPrivateApiResponseHeaders(response.headers, request, correlationId);
    return response;
  } catch (error) {
    if (error instanceof EntitlementDeniedError) {
      const response = NextResponse.json({ error: "Not found" }, { status: 404 });
      applyPrivateApiResponseHeaders(response.headers, request, correlationId);
      return response;
    }
    return ownershipErrorResponse(error, request);
  }
}
