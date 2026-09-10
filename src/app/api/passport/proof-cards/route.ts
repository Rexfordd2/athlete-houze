import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { athletePassports } from "@/db/schema";
import { redactErrorForClient } from "@/lib/dev/mvp-guards";
import { createPassportProofCards } from "@/lib/passport";
import {
  passportActorFromAccess,
  requirePassportForAthlete,
} from "@/lib/passport/authorize-passport-entity";
import {
  ownershipErrorResponse,
  requireApiAthleteWrite,
} from "@/lib/auth/api-guards";
import { resolvePrimaryOwnedAthleteId } from "@/lib/auth/page-guards";

const bodySchema = z.object({
  athleteId: z.string().uuid().optional(),
  passportId: z.string().uuid().optional(),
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

    let passportId = body.passportId;
    if (passportId) {
      // A submitted passport id must belong to the authorized athlete.
      await requirePassportForAthlete(passportId, athleteId);
    } else {
      const [passport] = await db
        .select({ id: athletePassports.id })
        .from(athletePassports)
        .where(eq(athletePassports.athleteId, athleteId))
        .limit(1);
      passportId = passport?.id;
    }

    const result = await createPassportProofCards(db, {
      athleteId,
      passportId,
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
      { error: redactErrorForClient(error, "Proof card generation failed") },
      { status: 500 },
    );
  }
}
