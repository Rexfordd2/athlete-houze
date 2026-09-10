import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { setGamespeedEvidencePassportApproval } from "@/lib/intelligence-spine";
import {
  ownershipErrorResponse,
  requireApiAthleteWrite,
} from "@/lib/auth/api-guards";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  approve: z.boolean(),
});

type RouteContext = { params: Promise<{ athleteId: string; evidenceId: string }> };

/**
 * Explicit athlete approval before GameSpeed evidence may appear on Passport.
 * Private-by-default until this succeeds.
 */
export async function POST(request: Request, context: RouteContext) {
  const { athleteId, evidenceId } = await context.params;
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    await requireApiAthleteWrite(athleteId, "passport_config");
    const result = await setGamespeedEvidencePassportApproval(db, {
      athleteId,
      evidenceId,
      approve: body.approve,
    });
    if (!result.ok) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    return ownershipErrorResponse(error, request);
  }
}
