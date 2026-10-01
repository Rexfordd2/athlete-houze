import { recruitingTransferApplicationEnabled } from "@/lib/recruiting-transfer/application";
import { completeDevelopmentNilRosterConnect } from "@/lib/recruiting-transfer/pairing";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import {
  authenticateAppReportRequest,
  assertSourceScopeMatchesPayload,
  completeNilRosterConnect,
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
 * NIL Roster server completes a pairing. Auth is HMAC/Bearer.
 * A claimed Houze athleteId is ignored and is not accepted as ownership proof.
 * The source user id must be the signed-in owned NIL Roster account.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const auth = authenticateAppReportRequest({
    authorizationHeader: request.headers.get("authorization"),
    signatureHeader: request.headers.get("x-ah-signature"),
    timestampHeader: request.headers.get("x-ah-timestamp"),
    sourceHeader: request.headers.get("x-ah-source") ?? "nil_roster",
    rawBody,
  });
  if (!auth.ok) {
    return NextResponse.json(
      { error: publicErrorMessage(auth.errorCode), code: auth.errorCode },
      { status: 401 },
    );
  }
  const scope = assertSourceScopeMatchesPayload({
    sourceScope: auth.sourceScope,
    payloadSourceApp: "nil_roster",
  });
  if (!scope.ok) {
    return NextResponse.json(
      { error: publicErrorMessage(scope.errorCode), code: scope.errorCode },
      { status: 401 },
    );
  }

  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(JSON.parse(rawBody));
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const input = {
    connectCode: parsed.connectCode,
    externalAthleteId: parsed.externalAthleteId,
    backfillConsented: parsed.backfillConsented,
  };
  const result = recruitingTransferApplicationEnabled()
    ? await completeDevelopmentNilRosterConnect(input)
    : await completeNilRosterConnect(db, input);
  if (!result.ok) {
    const status =
      result.errorCode === "IDENTITY_CONFLICT"
        ? 409
        : result.errorCode === "CONNECT_CODE_EXPIRED"
          ? 410
          : 400;
    return NextResponse.json({ error: result.errorCode, code: result.errorCode }, { status });
  }

  return NextResponse.json({
    status: "linked",
    athleteId: result.athleteId,
    identityId: result.identityId,
    reattachedCount: result.reattachedCount,
    enrollmentKind: "production",
    backfillConsented: parsed.backfillConsented,
  });
}
