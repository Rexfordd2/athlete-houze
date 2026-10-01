import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { redactErrorForClient } from "@/lib/dev/mvp-guards";
import { generateAthletePassport } from "@/lib/passport";
import { passportActorFromAccess } from "@/lib/passport/authorize-passport-entity";
import {
  ownershipErrorResponse,
  requireApiAthleteWrite,
} from "@/lib/auth/api-guards";
import { resolvePrimaryOwnedAthleteId } from "@/lib/auth/page-guards";

const bodySchema = z.object({
  athleteId: z.string().uuid().optional(),
  forceRegenerate: z.boolean().optional(),
  userId: z.string().optional(),
});

export async function POST(request: Request) {
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json().catch(() => ({})));
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    void body.userId;
    const owned = await resolvePrimaryOwnedAthleteId();
    const athleteId = body.athleteId ?? owned;
    if (!athleteId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const access = await requireApiAthleteWrite(athleteId, "passport_config");

    const result = await generateAthletePassport(db, {
      athleteId,
      forceRegenerate: body.forceRegenerate,
      actor: passportActorFromAccess(access, athleteId),
    });
    return NextResponse.json(result);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "OwnershipAuthorizationError" ||
        error.name === "AuthenticationRequiredError" ||
        error.name === "AccountDisabledError")
    ) {
      return ownershipErrorResponse(error);
    }
    return NextResponse.json(
      { error: redactErrorForClient(error, "Passport generation failed") },
      { status: 500 },
    );
  }
}
