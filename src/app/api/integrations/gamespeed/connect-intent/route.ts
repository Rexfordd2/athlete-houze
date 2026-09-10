import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { createGamespeedConnectIntent } from "@/lib/intelligence-spine";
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
 * their athlete. Redeemed later by the GameSpeed server, never by a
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
    const intent = await createGamespeedConnectIntent(db, {
      athleteId: body.athleteId,
      createdByUserId: access.user.id,
    });
    return NextResponse.json({
      athleteId: body.athleteId,
      sourceApp: "gamespeed",
      code: intent.code,
      expiresAt: intent.expiresAt,
      instructions:
        "Sign in to GameSpeed, open Athlete Houze in the account panel, paste this code, and confirm sharing. The code expires in 15 minutes and can be used once.",
    });
  } catch (error) {
    return ownershipErrorResponse(error, request);
  }
}
