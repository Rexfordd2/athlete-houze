import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { recordPartnerAcknowledgment } from "@/lib/launch/trial-partner-ack";
import type { ProofSprintPartner } from "@/db/schema";

export const runtime = "nodejs";

const PARTNERS = new Set<ProofSprintPartner>(["vanta", "nil_roster"]);

/**
 * Signed partner acknowledgment ingest for the Proof Sprint trial ledger.
 * Athlete ID is taken from the verified body after HMAC check; claimed
 * identities alone never authorize access.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const partner = String(body.partner ?? "").trim() as ProofSprintPartner;
  if (!PARTNERS.has(partner)) {
    return NextResponse.json({ error: "UNKNOWN_PARTNER" }, { status: 400 });
  }

  const athleteId = String(body.athleteId ?? "").trim();
  const externalAccountId = String(body.externalAccountId ?? "").trim();
  const acknowledgmentId = String(body.acknowledgmentId ?? "").trim();
  if (!athleteId || !externalAccountId || !acknowledgmentId) {
    return NextResponse.json({ error: "MISSING_FIELDS" }, { status: 400 });
  }

  const db = getDb();
  const result = await recordPartnerAcknowledgment(db, {
    partner,
    athleteId,
    externalAccountId,
    acknowledgmentId,
    rawBody,
    timestampHeader: request.headers.get("x-ah-timestamp"),
    signatureHeader: request.headers.get("x-ah-signature"),
    expiresAt:
      typeof body.expiresAt === "string" ? body.expiresAt : null,
    metadata: {
      packageRef:
        typeof body.packageId === "string" ? body.packageId : undefined,
    },
  });

  if (!result.ok) {
    const status =
      result.errorCode === "AUTH_NOT_CONFIGURED"
        ? 503
        : result.errorCode === "AUTH_REPLAY" ||
            result.errorCode === "AUTH_INVALID" ||
            result.errorCode === "AUTH_MISSING"
          ? 401
          : result.errorCode === "PACKAGE_NOT_FOUND" ||
              result.errorCode === "PACKAGE_NOT_PAID"
            ? 409
            : 403;
    return NextResponse.json({ error: result.errorCode }, { status });
  }

  return NextResponse.json(
    { ok: true, id: result.id, created: result.created },
    { status: result.created ? 201 : 200 },
  );
}
