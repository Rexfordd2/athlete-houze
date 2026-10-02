import { NextResponse } from "next/server";
import { db } from "@/db/client";
import {
  isMissingSchemaError,
  SchemaNotReadyError,
} from "@/lib/db/schema-readiness";
import {
  ownershipErrorResponse,
  requireApiAthleteRead,
} from "@/lib/auth/api-guards";
import { listAthleteDelivery } from "@/lib/operating";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ athleteId: string }> };

/**
 * Permitted athlete/family feed.
 * Ownership-scoped. Operator notes, prompts, and other athletes never appear.
 */
export async function GET(_request: Request, context: RouteContext) {
  const { athleteId } = await context.params;
  try {
    await requireApiAthleteRead(athleteId, "journey");
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  try {
    const items = await listAthleteDelivery(db, athleteId);
    return NextResponse.json({ items });
  } catch (error) {
    if (error instanceof SchemaNotReadyError || isMissingSchemaError(error)) {
      return NextResponse.json(
        { error: "Service is not fully configured yet", code: "SCHEMA_NOT_READY" },
        { status: 503, headers: { "Retry-After": "60" } },
      );
    }
    return NextResponse.json(
      { error: "Failed to load the athlete feed" },
      { status: 500 },
    );
  }
}
