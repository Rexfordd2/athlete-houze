import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { redactErrorForClient } from "@/lib/dev/mvp-guards";
import { publishAthletePassport } from "@/lib/passport";
import { authorizePassportWrite } from "@/lib/passport/authorize-passport-entity";
import { ownershipErrorResponse } from "@/lib/auth/api-guards";

const bodySchema = z.object({
  passportId: z.string().uuid(),
});

export async function POST(request: Request) {
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    // Resolves the passport's athlete, then requires real write access to it.
    // A missing passport and an unauthorized one are indistinguishable here.
    const { passport, actor } = await authorizePassportWrite(body.passportId);
    const result = await publishAthletePassport(db, {
      athleteId: passport.athleteId,
      passportId: body.passportId,
      actor,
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
      { error: redactErrorForClient(error, "Publish failed") },
      { status: 500 },
    );
  }
}
