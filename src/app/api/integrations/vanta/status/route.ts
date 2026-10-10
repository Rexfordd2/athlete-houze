import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { loadVantaConnectionView } from "@/lib/intelligence-spine";
import {
  ownershipErrorResponse,
  requireApiAthleteRead,
} from "@/lib/auth/api-guards";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  athleteId: z.string().uuid(),
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  let query: z.infer<typeof querySchema>;
  try {
    query = querySchema.parse({ athleteId: url.searchParams.get("athleteId") });
  } catch {
    return NextResponse.json({ error: "Invalid athleteId" }, { status: 400 });
  }

  try {
    await requireApiAthleteRead(query.athleteId, "journey");
    const connection = await loadVantaConnectionView(db, query.athleteId);
    return NextResponse.json({ athleteId: query.athleteId, connection });
  } catch (error) {
    return ownershipErrorResponse(error, request);
  }
}
