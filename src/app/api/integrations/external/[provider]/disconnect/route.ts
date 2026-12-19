import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireApiAthleteWrite } from "@/lib/auth/api-guards";
import { disconnectExternalProvider } from "@/lib/integrations/external/store";
import { externalErrorResponse } from "@/lib/integrations/external/http";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ athleteId: z.string().uuid() });

/** Removes a link or a connection and deletes its stored tokens. */
export async function POST(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  try {
    await requireApiAthleteWrite(body.athleteId, "consent");
    const result = await disconnectExternalProvider(db, { athleteId: body.athleteId, provider });
    return NextResponse.json(result);
  } catch (error) {
    return externalErrorResponse(error, request);
  }
}
