import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { createVantaConnectIntent } from "@/lib/intelligence-spine";
import {
  ownershipErrorResponse,
  requireApiAthleteWrite,
} from "@/lib/auth/api-guards";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  athleteId: z.string().uuid(),
});

/**
 * An owner with consent rights creates a one-time code bound to this athlete.
 * Only the Vanta server redeems it, for its own signed-in user.
 */
export async function POST(request: Request) {
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    const access = await requireApiAthleteWrite(body.athleteId, "consent");
    const intent = await createVantaConnectIntent(db, {
      athleteId: body.athleteId,
      createdByUserId: access.user.id,
    });
    return NextResponse.json({
      athleteId: body.athleteId,
      sourceApp: "vanta",
      code: intent.code,
      expiresAt: intent.expiresAt,
      instructions:
        "Sign in to Vanta, open Settings, find Athlete Houze sharing, paste this code, and confirm sharing. The code expires in 15 minutes and can be used once.",
    });
  } catch (error) {
    return ownershipErrorResponse(error, request);
  }
}
