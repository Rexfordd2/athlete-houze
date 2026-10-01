import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import {
  loadNilRosterConnectionView,
  nilRosterIngestConfigured,
} from "@/lib/intelligence-spine";
import {
  ownershipErrorResponse,
  requireApiAthleteRead,
} from "@/lib/auth/api-guards";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  athleteId: z.string().uuid(),
});

export async function GET(request: Request) {
  const athleteId = new URL(request.url).searchParams.get("athleteId");
  const parsed = querySchema.safeParse({ athleteId });
  if (!parsed.success) {
    return NextResponse.json({ error: "athleteId required" }, { status: 400 });
  }

  try {
    await requireApiAthleteRead(parsed.data.athleteId, "journey");
    const connection = await loadNilRosterConnectionView(db, parsed.data.athleteId, {
      ingestConfigured: nilRosterIngestConfigured(),
    });
    return NextResponse.json({ athleteId: parsed.data.athleteId, connection });
  } catch (error) {
    return ownershipErrorResponse(error, request);
  }
}
