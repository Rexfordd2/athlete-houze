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
    const bundle = await assembleAthleteIntelligence(db, {
      athleteId,
      viewerRole: roleParsed.data,
      persist: false,
    });
    return NextResponse.json(bundle);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "OwnershipAuthorizationError" ||
        error.name === "AuthenticationRequiredError" ||
        error.name === "AccountDisabledError")
    ) {
      return ownershipErrorResponse(error);
    }
    return NextResponse.json(
      { error: "Failed to assemble intelligence" },
      { status: 500 },
    );
  }
}
