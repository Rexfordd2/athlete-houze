import { recruitingTransferApplicationEnabled } from "@/lib/recruiting-transfer/application";
import { disconnectDevelopmentNilRosterAthlete } from "@/lib/recruiting-transfer/pairing";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { disconnectNilRosterConnection } from "@/lib/intelligence-spine";
import {
  ownershipErrorResponse,
  requireApiAthleteWrite,
} from "@/lib/auth/api-guards";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  athleteId: z.string().uuid(),
});

export async function POST(request: Request) {
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    await requireApiAthleteWrite(body.athleteId, "consent");
    if (recruitingTransferApplicationEnabled()) {
      await disconnectDevelopmentNilRosterAthlete(body.athleteId);
    } else {
      await disconnectNilRosterConnection(db, body.athleteId);
    }
    return NextResponse.json({
      athleteId: body.athleteId,
      status: "disconnected",
    });
  } catch (error) {
    return ownershipErrorResponse(error, request);
  }
}
