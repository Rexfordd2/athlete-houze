import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { athletePassports } from "@/db/schema";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  assertDemoMutationAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { createPassportProofCards } from "@/lib/passport";

const bodySchema = z.object({
  athleteId: z.string().uuid().optional(),
  passportId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  try {
    assertDemoMutationAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json().catch(() => ({})));
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const athleteId = body.athleteId ?? DEMO_ATHLETE_ID;
  let passportId = body.passportId;
  if (!passportId) {
    const [passport] = await db
      .select({ id: athletePassports.id })
      .from(athletePassports)
      .where(eq(athletePassports.athleteId, athleteId))
      .limit(1);
    passportId = passport?.id;
  }

  try {
    const result = await createPassportProofCards(db, { athleteId, passportId });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Proof card generation failed") },
      { status: 500 },
    );
  }
}
