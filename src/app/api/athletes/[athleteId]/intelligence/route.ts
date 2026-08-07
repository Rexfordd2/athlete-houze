import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { assembleAthleteIntelligence, STAKEHOLDER_ROLES } from "@/lib/intelligence-spine";
import {
  ownershipErrorResponse,
  requireApiAthleteRead,
} from "@/lib/auth/api-guards";

export const dynamic = "force-dynamic";

const roleSchema = z.enum(STAKEHOLDER_ROLES);

type RouteContext = { params: Promise<{ athleteId: string }> };

/**
 * GET /api/athletes/<athleteId>/intelligence
 * Clerk-authenticated, ownership-scoped intelligence bundle.
 *
 * Authorization failures (missing / inaccessible athlete) map to existence-hiding
 * 404 via ownershipErrorResponse. Assembly failures after a successful auth check
 * remain controlled 500s and must not be collapsed into 404.
 */
export async function GET(request: Request, context: RouteContext) {
  const { athleteId } = await context.params;
  const roleParam =
    new URL(request.url).searchParams.get("role") ?? "athlete";
  const roleParsed = roleSchema.safeParse(roleParam);
  if (!roleParsed.success) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  try {
    await requireApiAthleteRead(athleteId, "journey");
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  try {
    const bundle = await assembleAthleteIntelligence(db, {
      athleteId,
      viewerRole: roleParsed.data,
      persist: false,
    });
    return NextResponse.json(bundle);
  } catch {
    return NextResponse.json(
      { error: "Failed to assemble intelligence" },
      { status: 500 },
    );
  }
}
