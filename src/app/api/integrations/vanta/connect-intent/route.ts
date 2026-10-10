import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { createVantaConnectIntent } from "@/lib/intelligence-spine";
import { requireCommercialProofSprintEligibility } from "@/lib/launch-fulfillment/commercial-eligibility";
import {
  ownershipErrorResponse,
  requireApiAthleteWrite,
} from "@/lib/auth/api-guards";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  athleteId: z.string().uuid(),
});

/**
 * Authenticated Houze owner creates a short-lived pairing code bound to
 * their athlete. Redeemed later by the Vanta server, never by a
 * client-claimed athlete id.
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
    await requireCommercialProofSprintEligibility(body.athleteId);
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
        "Sign in to Vanta, open Athlete Houze pairing, paste this code, and confirm sharing. The code expires in 15 minutes and can be used once. Premium trial is not activated by pairing alone.",
    });
  } catch (error) {
    return ownershipErrorResponse(error, request);
  }
}
