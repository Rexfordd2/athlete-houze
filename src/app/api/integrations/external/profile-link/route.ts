import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireApiAthleteWrite } from "@/lib/auth/api-guards";
import { saveProfileReference } from "@/lib/integrations/external/store";
import { externalErrorResponse } from "@/lib/integrations/external/http";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  athleteId: z.string().uuid(),
  provider: z.string().min(1).max(40),
  value: z.string().min(1).max(300),
});

/**
 * Saves a Hudl, MaxPreps or Opendorse profile link, or an NCAA Eligibility
 * Center ID. Houze never opens the page; the value is shown as self-reported.
 * Remove it with POST /api/integrations/external/{provider}/disconnect.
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
    const saved = await saveProfileReference(db, {
      athleteId: body.athleteId,
      provider: body.provider,
      value: body.value,
      userId: access.user.id,
    });
    return NextResponse.json({ ...saved, verifiedByHouze: false });
  } catch (error) {
    return externalErrorResponse(error, request);
  }
}
