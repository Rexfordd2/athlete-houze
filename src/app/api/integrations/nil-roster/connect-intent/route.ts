import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { createNilRosterConnectIntent } from "@/lib/intelligence-spine";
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
 * their athlete. Redeemed later by the NIL Roster server, never by a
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
    // A code can grant consented cross-app data sharing. Ownership alone
    // does not prove current terms/privacy or youth guardian authorization.
    await requireCommercialProofSprintEligibility(body.athleteId);
    const intent = await createNilRosterConnectIntent(db, {
      athleteId: body.athleteId,
      createdByUserId: access.user.id,
    });
    return NextResponse.json({
      athleteId: body.athleteId,
      sourceApp: "nil_roster",
      code: intent.code,
      expiresAt: intent.expiresAt,
      instructions:
        "Sign in to NIL Roster / Athlete Ledger, open Athlete Houze, paste this code, and confirm sharing. The code expires in 15 minutes and can be used once. Canary accounts cannot redeem this path.",
    });
  } catch (error) {
    return ownershipErrorResponse(error, request);
  }
}
