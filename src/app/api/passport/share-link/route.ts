import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { athletePassports } from "@/db/schema";
import {
  assertDemoMutationAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { createPassportShareLink } from "@/lib/passport";

const bodySchema = z.object({
  passportId: z.string().uuid(),
  audience: z
    .enum(["parent", "coach", "recruiter", "sponsor", "operator", "demo"])
    .optional(),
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
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    const [passport] = await db
      .select()
      .from(athletePassports)
      .where(eq(athletePassports.id, body.passportId))
      .limit(1);
    if (!passport) {
      return NextResponse.json({ error: "Passport not found" }, { status: 404 });
    }
    const result = await createPassportShareLink(db, {
      athleteId: passport.athleteId,
      passportId: body.passportId,
      audience: body.audience,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Share link creation failed") },
      { status: 500 },
    );
  }
}
