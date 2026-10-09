import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  proofSprintPartnerAcknowledgments,
  type ProofSprintPartner,
} from "@/db/schema";
import { getProofSprintCaseForAthlete } from "@/lib/launch-fulfillment/store";
import {
  verifyHmacSignature,
  getAppReportHmacSecret,
} from "@/lib/intelligence-spine/auth";

function partnerHmacSecret(partner: ProofSprintPartner): string | null {
  if (partner === "nil_roster") {
    return (
      process.env.APP_REPORT_HMAC_SECRET_NIL_ROSTER?.trim() ||
      process.env.APP_REPORT_TOKEN_NIL_ROSTER?.trim() ||
      getAppReportHmacSecret()
    );
  }
  return (
    process.env.APP_REPORT_HMAC_SECRET_VANTA?.trim() ||
    process.env.APP_REPORT_TOKEN_VANTA?.trim() ||
    getAppReportHmacSecret()
  );
}

export type PartnerAckRecordInput = {
  partner: ProofSprintPartner;
  athleteId: string;
  externalAccountId: string;
  acknowledgmentId: string;
  rawBody: string;
  timestampHeader: string | null | undefined;
  signatureHeader: string | null | undefined;
  expiresAt?: string | null;
  metadata?: Record<string, unknown>;
  now?: Date;
};

/**
 * Persist a signed partner acknowledgment for one athlete + paid package.
 * Idempotent on (partner, acknowledgmentId). Rejects HMAC failures.
 */
export async function recordPartnerAcknowledgment(
  db: DbExecutor,
  input: PartnerAckRecordInput,
): Promise<
  | { ok: true; id: string; created: boolean }
  | {
      ok: false;
      errorCode:
        | "AUTH_NOT_CONFIGURED"
        | "AUTH_INVALID"
        | "AUTH_REPLAY"
        | "AUTH_MISSING"
        | "PACKAGE_NOT_FOUND"
        | "PACKAGE_NOT_PAID"
        | "ATHLETE_MISMATCH";
    }
> {
  const secret = partnerHmacSecret(input.partner);
  if (!secret) return { ok: false, errorCode: "AUTH_NOT_CONFIGURED" };

  const verified = verifyHmacSignature({
    rawBody: input.rawBody,
    timestampHeader: input.timestampHeader,
    signatureHeader: input.signatureHeader,
    secret,
  });
  if (!verified.ok) {
    if (verified.errorCode === "AUTH_REPLAY") {
      return { ok: false, errorCode: "AUTH_REPLAY" };
    }
    if (verified.errorCode === "AUTH_MISSING") {
      return { ok: false, errorCode: "AUTH_MISSING" };
    }
    if (verified.errorCode === "AUTH_NOT_CONFIGURED") {
      return { ok: false, errorCode: "AUTH_NOT_CONFIGURED" };
    }
    return { ok: false, errorCode: "AUTH_INVALID" };
  }

  const caseRow = await getProofSprintCaseForAthlete(input.athleteId);
  if (!caseRow) return { ok: false, errorCode: "PACKAGE_NOT_FOUND" };
  if (caseRow.athleteId !== input.athleteId) {
    return { ok: false, errorCode: "ATHLETE_MISMATCH" };
  }
  if (
    caseRow.paymentStatus !== "paid_offline" ||
    caseRow.state.accessPath !== "commercial_reservation"
  ) {
    return { ok: false, errorCode: "PACKAGE_NOT_PAID" };
  }

  const now = input.now ?? new Date();
  const [existing] = await db
    .select()
    .from(proofSprintPartnerAcknowledgments)
    .where(
      and(
        eq(proofSprintPartnerAcknowledgments.partner, input.partner),
        eq(
          proofSprintPartnerAcknowledgments.acknowledgmentId,
          input.acknowledgmentId,
        ),
      ),
    )
    .limit(1);

  if (existing) {
    if (
      existing.athleteId !== input.athleteId ||
      existing.packageId !== caseRow.packageId
    ) {
      return { ok: false, errorCode: "ATHLETE_MISMATCH" };
    }
    return { ok: true, id: existing.id, created: false };
  }

  const [inserted] = await db
    .insert(proofSprintPartnerAcknowledgments)
    .values({
      athleteId: input.athleteId,
      packageId: caseRow.packageId,
      partner: input.partner,
      externalAccountId: input.externalAccountId.trim(),
      acknowledgmentId: input.acknowledgmentId.trim(),
      signatureVerifiedAt: now,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      metadata: {
        ...(input.metadata ?? {}),
        partner: input.partner,
      },
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: proofSprintPartnerAcknowledgments.id });

  return { ok: true, id: inserted.id, created: true };
}

export async function revokePartnerAcknowledgment(
  db: DbExecutor,
  input: {
    partner: ProofSprintPartner;
    athleteId: string;
    acknowledgmentId?: string;
    now?: Date;
  },
): Promise<number> {
  const now = input.now ?? new Date();
  const conditions = [
    eq(proofSprintPartnerAcknowledgments.partner, input.partner),
    eq(proofSprintPartnerAcknowledgments.athleteId, input.athleteId),
    isNull(proofSprintPartnerAcknowledgments.revokedAt),
  ];
  if (input.acknowledgmentId) {
    conditions.push(
      eq(
        proofSprintPartnerAcknowledgments.acknowledgmentId,
        input.acknowledgmentId,
      ),
    );
  }
  const updated = await db
    .update(proofSprintPartnerAcknowledgments)
    .set({ revokedAt: now, updatedAt: now })
    .where(and(...conditions))
    .returning({ id: proofSprintPartnerAcknowledgments.id });
  return updated.length;
}
