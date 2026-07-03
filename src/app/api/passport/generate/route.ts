import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  assertDemoMutationAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { generateAthletePassport } from "@/lib/passport";

const bodySchema = z.object({
  athleteId: z.string().uuid().optional(),
  forceRegenerate: z.boolean().optional(),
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

  try {
    const result = await generateAthletePassport(db, {
      athleteId: body.athleteId ?? DEMO_ATHLETE_ID,
      forceRegenerate: body.forceRegenerate,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Passport generation failed") },
      { status: 500 },
    );
  }
}
