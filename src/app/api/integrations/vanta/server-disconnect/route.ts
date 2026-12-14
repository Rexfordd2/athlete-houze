import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import {
  authenticateAppReportRequest,
  disconnectVantaByExternalId,
  publicErrorMessage,
} from "@/lib/intelligence-spine";

export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    externalAthleteId: z.string().uuid(),
  })
  .strict();

/**
 * Vanta server disconnect, for an athlete who stops sharing in Vanta Settings.
 * The Vanta user id comes from the signed server body; a claimed Houze
 * athlete id is rejected. The answer is the same whether or not a link existed.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const auth = authenticateAppReportRequest({
    authorizationHeader: request.headers.get("authorization"),
    signatureHeader: request.headers.get("x-ah-signature"),
    timestampHeader: request.headers.get("x-ah-timestamp"),
    sourceHeader: request.headers.get("x-ah-source") ?? "vanta",
    rawBody,
  });
  if (!auth.ok) {
    return NextResponse.json(
      { error: publicErrorMessage(auth.errorCode), code: auth.errorCode },
      { status: 401 },
    );
  }
  if (auth.sourceScope !== "shared") {
    return NextResponse.json(
      { error: publicErrorMessage("AUTH_INVALID"), code: "AUTH_INVALID" },
      { status: 401 },
    );
  }

  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(JSON.parse(rawBody));
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  await disconnectVantaByExternalId(db, parsed.externalAthleteId);
  return NextResponse.json({ status: "disconnected" });
}
