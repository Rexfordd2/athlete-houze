import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { disconnectVantaConnection } from "@/lib/intelligence-spine";
import { revokeProofSprintTrial } from "@/lib/launch/trial-activation-store";
import {
  ownershipErrorResponse,
  requireApiAthleteWrite,
} from "@/lib/auth/api-guards";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  athleteId: z.string().uuid(),
});

/**
 * Owner-initiated Vanta unlink. Also revokes any active Proof Sprint trial
 * that depended on partner acknowledgment for this athlete.
 */
export async function POST(request: Request) {
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    await requireApiAthleteWrite(body.athleteId, "consent");
    await disconnectVantaConnection(db, body.athleteId);
    await revokeProofSprintTrial({
      athleteId: body.athleteId,
      reason: "partner_ack_revoked",
    }).catch(() => null);
    return NextResponse.json({ status: "disconnected", athleteId: body.athleteId });
  } catch (error) {
    return ownershipErrorResponse(error, request);
  }
}
