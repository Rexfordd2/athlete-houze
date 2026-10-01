import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { athleteExternalIdentities } from "@/db/schema";
import { authenticateAppReportRequest } from "@/lib/intelligence-spine/auth";
import { recruitingTransferApplicationConfig } from "@/lib/recruiting-transfer/application";

export const dynamic = "force-dynamic";
const bodySchema = z.object({ externalAthleteId: z.string().uuid() }).strict();

/** Reconcile a lost pairing ACK using the authenticated NIL account identity. */
export async function POST(request: Request) {
  try { recruitingTransferApplicationConfig(); } catch {
    return NextResponse.json({ error: "Recruiting development integration is disabled" }, { status: 503 });
  }
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > 4096) return NextResponse.json({ error: "Body too large" }, { status: 413 });
  const authenticated = authenticateAppReportRequest({ rawBody, signatureHeader: request.headers.get("x-ah-signature"), timestampHeader: request.headers.get("x-ah-timestamp"), sourceHeader: request.headers.get("x-ah-source"), authorizationHeader: null });
  if (!authenticated.ok || authenticated.mode !== "hmac" || authenticated.sourceScope !== "nil_roster") {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  let body: z.infer<typeof bodySchema>;
  try { body = bodySchema.parse(JSON.parse(rawBody)); } catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }
  const rows = await db.select({ athleteId: athleteExternalIdentities.athleteId, identityId: athleteExternalIdentities.id, externalAthleteId: athleteExternalIdentities.externalAthleteId }).from(athleteExternalIdentities)
    .where(and(eq(athleteExternalIdentities.sourceApp, "nil_roster"), eq(athleteExternalIdentities.externalAthleteId, body.externalAthleteId), eq(athleteExternalIdentities.status, "linked"), eq(athleteExternalIdentities.linkedBy, "nil_roster_connect"), isNotNull(athleteExternalIdentities.consentedAt), isNull(athleteExternalIdentities.disconnectedAt))).limit(1);
  return NextResponse.json(rows[0] ? { status: "linked", ...rows[0] } : { status: "not_linked" });
}
