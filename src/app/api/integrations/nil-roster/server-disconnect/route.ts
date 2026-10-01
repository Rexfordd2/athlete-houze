import { recruitingTransferApplicationEnabled } from "@/lib/recruiting-transfer/application";
import { disconnectDevelopmentNilRosterAccount } from "@/lib/recruiting-transfer/pairing";
import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { athleteExternalIdentities } from "@/db/schema";
import {
  authenticateAppReportRequest,
  assertSourceScopeMatchesPayload,
  disconnectExternalIdentity,
  publicErrorMessage,
} from "@/lib/intelligence-spine";

export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    externalAthleteId: z.string().uuid(),
  })
  .strict();

/**
 * NIL Roster server disconnect. The source user id is taken from the
 * authenticated server body, not a claimed Houze athlete id.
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

  if (recruitingTransferApplicationEnabled()) {
    await disconnectDevelopmentNilRosterAccount(parsed.externalAthleteId);
    return NextResponse.json({ status: "disconnected" });
  }

  const [mapping] = await db
    .select()
    .from(athleteExternalIdentities)
    .where(
      and(
        eq(athleteExternalIdentities.sourceApp, "nil_roster"),
        eq(athleteExternalIdentities.externalAthleteId, parsed.externalAthleteId),
      ),
    )
    .limit(1);
  if (mapping) {
    await disconnectExternalIdentity(db, {
      athleteId: mapping.athleteId,
      sourceApp: "nil_roster",
      externalAthleteId: parsed.externalAthleteId,
    });
  }
  return NextResponse.json({ status: "disconnected" });
}
