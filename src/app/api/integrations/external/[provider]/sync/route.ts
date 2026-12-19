import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireApiAthleteWrite } from "@/lib/auth/api-guards";
import { isOAuthProvider } from "@/lib/integrations/external/oauth";
import { syncExternalConnection } from "@/lib/integrations/external/store";
import { externalErrorResponse } from "@/lib/integrations/external/http";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ athleteId: z.string().uuid() });

/** Pulls recent Polar exercises or WHOOP recoveries into the athlete's private signals. */
export async function POST(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  if (!isOAuthProvider(provider)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  try {
    await requireApiAthleteWrite(body.athleteId, "consent");
    const result = await syncExternalConnection(db, { athleteId: body.athleteId, provider });
    return NextResponse.json(result, { status: result.ok ? 200 : 502 });
  } catch (error) {
    return externalErrorResponse(error, request);
  }
}
