import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import {
  authenticateAppReportRequest,
  completeVantaConnect,
  publicErrorMessage,
} from "@/lib/intelligence-spine";

export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    connectCode: z.string().min(8).max(40),
    externalAthleteId: z.string().uuid(),
    athleteConsent: z.literal(true),
    backfillConsented: z.boolean().optional().default(false),
  })
  .strict();

/**
 * The Vanta server completes a pairing for its signed-in user. A Houze
 * athleteId in the body is rejected; the athlete comes only from the code.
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
  if (auth.sourceScope !== "shared" && auth.sourceScope !== "vanta") {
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

  const result = await completeVantaConnect(db, {
    connectCode: parsed.connectCode,
    externalAthleteId: parsed.externalAthleteId,
    backfillConsented: parsed.backfillConsented,
  });
  if (!result.ok) {
    const status =
      result.errorCode === "IDENTITY_CONFLICT"
        ? 409
        : result.errorCode === "CONNECT_CODE_EXPIRED"
          ? 410
          : result.errorCode === "CONSENT_STORE_UNAVAILABLE"
            ? 503
            : 400;
    return NextResponse.json({ error: result.errorCode, code: result.errorCode }, { status });
  }

  return NextResponse.json({
    status: "linked",
    identityId: result.identityId,
    reattachedCount: result.reattachedCount,
    backfillConsented: parsed.backfillConsented,
  });
}
