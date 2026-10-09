import "server-only";

import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  accessGrants,
  proofSprintTrialActivations,
} from "@/db/schema";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import {
  computeTrialEndsAt,
  evaluateTrialActivation,
  evaluateTrialExpiry,
  evaluateTrialRevocation,
  sanitizeEvidenceSnapshot,
  trialIdempotencyKey,
  type DurableTrialEvidence,
} from "@/lib/launch/trial-lifecycle";
import { loadDurableTrialEvidence } from "@/lib/launch/trial-evidence";
import { PROOF_SPRINT_PREMIUM_TRIAL } from "@/lib/launch/offer";

export type TrialActivationResult =
  | {
      ok: true;
      status: string;
      activationId: string;
      accessGrantId: string | null;
      activatedAt: string | null;
      endsAt: string | null;
      unchanged?: boolean;
    }
  | {
      ok: false;
      errorCode: string;
      error: string;
      status?: string;
    };

export async function getTrialActivationForAthlete(athleteId: string) {
  return withSchemaReadiness(async () => {
    const db = getDb();
    const [row] = await db
      .select()
      .from(proofSprintTrialActivations)
      .where(eq(proofSprintTrialActivations.athleteId, athleteId))
      .limit(1);
    return row ?? null;
  }, "proof-sprint-trial-get");
}

/**
 * Operator-only activation. Never advertises active on partial partner failure.
 * Idempotent for the same package/athlete key.
 */
export async function activateProofSprintTrial(input: {
  athleteId: string;
  operatorUserId: string;
  independentlyReviewedByOperator: boolean;
  now?: Date;
}): Promise<TrialActivationResult> {
  return withSchemaReadiness(async () => {
    if (input.independentlyReviewedByOperator !== true) {
      return {
        ok: false,
        errorCode: "OPERATOR_REVIEW_REQUIRED",
        error: "Operator review of partner acknowledgments is required.",
      };
    }

    const now = input.now ?? new Date();
    const evidence = await loadDurableTrialEvidence({
      athleteId: input.athleteId,
      now,
    });
    if (!evidence.packageId) {
      return {
        ok: false,
        errorCode: "PACKAGE_NOT_FOUND",
        error: "No paid Proof Sprint package exists for this athlete.",
      };
    }

    const db = getDb();
    const idempotencyKey = trialIdempotencyKey(
      evidence.packageId,
      evidence.athleteId,
    );

    const [existing] = await db
      .select()
      .from(proofSprintTrialActivations)
      .where(eq(proofSprintTrialActivations.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existing?.status === "active") {
      const expiry = evaluateTrialExpiry({
        status: existing.status,
        endsAt: existing.endsAt,
        now,
      });
      if (expiry.to === "expired") {
        await expireActiveTrialGrant(db, existing, now);
        return {
          ok: true,
          status: "expired",
          activationId: existing.id,
          accessGrantId: existing.accessGrantId,
          activatedAt: existing.activatedAt?.toISOString() ?? null,
          endsAt: existing.endsAt?.toISOString() ?? null,
        };
      }
      return {
        ok: true,
        status: "active",
        activationId: existing.id,
        accessGrantId: existing.accessGrantId,
        activatedAt: existing.activatedAt?.toISOString() ?? null,
        endsAt: existing.endsAt?.toISOString() ?? null,
        unchanged: true,
      };
    }

    if (existing?.status === "revoked" || existing?.status === "expired") {
      return {
        ok: false,
        errorCode: "TERMINAL_STATE",
        error: `Trial is already ${existing.status}.`,
        status: existing.status,
      };
    }

    const transition = evaluateTrialActivation({
      currentStatus: existing?.status ?? "pending",
      evidence: {
        ...evidence,
        independentlyReviewedByOperator: true,
      },
      activatedAt: now,
      independentlyReviewedByOperator: true,
    });

    if (transition.to === "awaiting_partner_proof") {
      const row = await upsertActivationRow(db, {
        existingId: existing?.id ?? null,
        evidence,
        status: "awaiting_partner_proof",
        operatorUserId: input.operatorUserId,
        idempotencyKey,
        now,
      });
      return {
        ok: false,
        errorCode: "AWAITING_PARTNER_PROOF",
        error: "Verified Vanta and NIL Roster acknowledgments are required.",
        status: row.status,
      };
    }

    if (transition.to === "activation_failed") {
      const row = await upsertActivationRow(db, {
        existingId: existing?.id ?? null,
        evidence,
        status: "activation_failed",
        operatorUserId: input.operatorUserId,
        idempotencyKey,
        now,
        failureCode: transition.failureCode,
        failureDetail: transition.failureDetail,
      });
      return {
        ok: false,
        errorCode: transition.failureCode,
        error: transition.failureDetail,
        status: row.status,
      };
    }

    if (transition.to !== "active") {
      return {
        ok: false,
        errorCode: "NO_TRANSITION",
        error: "Activation could not proceed.",
      };
    }

    const endsAt = computeTrialEndsAt(now);
    const [grant] = await db
      .insert(accessGrants)
      .values({
        subjectType: "athlete",
        subjectId: evidence.athleteId,
        planCode: PROOF_SPRINT_PREMIUM_TRIAL.planCode,
        entitlementOverrides: [],
        status: "active",
        source: "trial",
        startsAt: now,
        endsAt,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: accessGrants.id });

    const row = await upsertActivationRow(db, {
      existingId: existing?.id ?? null,
      evidence,
      status: "active",
      operatorUserId: input.operatorUserId,
      idempotencyKey,
      now,
      activatedAt: now,
      endsAt,
      accessGrantId: grant.id,
      vantaAcknowledgmentId: evidence.vantaAcknowledgmentId,
      nilRosterAcknowledgmentId: evidence.nilRosterAcknowledgmentId,
    });

    return {
      ok: true,
      status: "active",
      activationId: row.id,
      accessGrantId: grant.id,
      activatedAt: now.toISOString(),
      endsAt: endsAt.toISOString(),
    };
  }, "proof-sprint-trial-activate");
}

export async function revokeProofSprintTrial(input: {
  athleteId: string;
  reason:
    | "operator_revoke"
    | "refund"
    | "consent_withdrawn"
    | "partner_ack_revoked"
    | "duplicate_request";
  now?: Date;
}): Promise<TrialActivationResult> {
  return withSchemaReadiness(async () => {
    const now = input.now ?? new Date();
    const db = getDb();
    const [existing] = await db
      .select()
      .from(proofSprintTrialActivations)
      .where(eq(proofSprintTrialActivations.athleteId, input.athleteId))
      .limit(1);

    if (!existing) {
      return {
        ok: false,
        errorCode: "NOT_FOUND",
        error: "No trial activation exists for this athlete.",
      };
    }

    const transition = evaluateTrialRevocation({
      status: existing.status,
      reason: input.reason,
    });
    if (transition.to === "unchanged") {
      return {
        ok: true,
        status: existing.status,
        activationId: existing.id,
        accessGrantId: existing.accessGrantId,
        activatedAt: existing.activatedAt?.toISOString() ?? null,
        endsAt: existing.endsAt?.toISOString() ?? null,
        unchanged: true,
      };
    }

    if (transition.to !== "revoked") {
      return {
        ok: false,
        errorCode: "NO_TRANSITION",
        error: "Trial could not be revoked.",
        status: existing.status,
      };
    }

    if (existing.accessGrantId) {
      await db
        .update(accessGrants)
        .set({ status: "revoked", updatedAt: now })
        .where(eq(accessGrants.id, existing.accessGrantId));
    }

    const [updated] = await db
      .update(proofSprintTrialActivations)
      .set({
        status: "revoked",
        revokedAt: now,
        revokeReason: transition.revokeReason,
        updatedAt: now,
      })
      .where(eq(proofSprintTrialActivations.id, existing.id))
      .returning();

    return {
      ok: true,
      status: "revoked",
      activationId: updated.id,
      accessGrantId: updated.accessGrantId,
      activatedAt: updated.activatedAt?.toISOString() ?? null,
      endsAt: updated.endsAt?.toISOString() ?? null,
    };
  }, "proof-sprint-trial-revoke");
}

export async function syncTrialExpiryForAthlete(
  athleteId: string,
  now = new Date(),
): Promise<TrialActivationResult | null> {
  return withSchemaReadiness(async () => {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(proofSprintTrialActivations)
      .where(
        and(
          eq(proofSprintTrialActivations.athleteId, athleteId),
          eq(proofSprintTrialActivations.status, "active"),
        ),
      )
      .limit(1);
    if (!existing) return null;
    const transition = evaluateTrialExpiry({
      status: existing.status,
      endsAt: existing.endsAt,
      now,
    });
    if (transition.to !== "expired") {
      return {
        ok: true,
        status: existing.status,
        activationId: existing.id,
        accessGrantId: existing.accessGrantId,
        activatedAt: existing.activatedAt?.toISOString() ?? null,
        endsAt: existing.endsAt?.toISOString() ?? null,
        unchanged: true,
      };
    }
    await expireActiveTrialGrant(db, existing, now);
    return {
      ok: true,
      status: "expired",
      activationId: existing.id,
      accessGrantId: existing.accessGrantId,
      activatedAt: existing.activatedAt?.toISOString() ?? null,
      endsAt: existing.endsAt?.toISOString() ?? null,
    };
  }, "proof-sprint-trial-expiry");
}

async function expireActiveTrialGrant(
  db: ReturnType<typeof getDb>,
  existing: {
    id: string;
    accessGrantId: string | null;
  },
  now: Date,
) {
  if (existing.accessGrantId) {
    await db
      .update(accessGrants)
      .set({ status: "expired", updatedAt: now })
      .where(eq(accessGrants.id, existing.accessGrantId));
  }
  await db
    .update(proofSprintTrialActivations)
    .set({ status: "expired", updatedAt: now })
    .where(eq(proofSprintTrialActivations.id, existing.id));
}

async function upsertActivationRow(
  db: ReturnType<typeof getDb>,
  input: {
    existingId: string | null;
    evidence: DurableTrialEvidence;
    status: string;
    operatorUserId: string;
    idempotencyKey: string;
    now: Date;
    activatedAt?: Date;
    endsAt?: Date;
    accessGrantId?: string;
    vantaAcknowledgmentId?: string | null;
    nilRosterAcknowledgmentId?: string | null;
    failureCode?: string;
    failureDetail?: string;
  },
) {
  const snapshot = sanitizeEvidenceSnapshot({
    ...input.evidence,
    independentlyReviewedByOperator: true,
  });

  if (input.existingId) {
    const [updated] = await db
      .update(proofSprintTrialActivations)
      .set({
        status: input.status,
        operatorUserId: input.operatorUserId,
        evidenceSnapshot: snapshot,
        activatedAt: input.activatedAt ?? null,
        endsAt: input.endsAt ?? null,
        accessGrantId: input.accessGrantId ?? null,
        vantaAcknowledgmentId: input.vantaAcknowledgmentId ?? null,
        nilRosterAcknowledgmentId: input.nilRosterAcknowledgmentId ?? null,
        failureCode: input.failureCode ?? null,
        failureDetail: input.failureDetail ?? null,
        updatedAt: input.now,
      })
      .where(eq(proofSprintTrialActivations.id, input.existingId))
      .returning();
    return updated;
  }

  const [inserted] = await db
    .insert(proofSprintTrialActivations)
    .values({
      packageId: input.evidence.packageId,
      athleteId: input.evidence.athleteId,
      status: input.status,
      operatorUserId: input.operatorUserId,
      evidenceSnapshot: snapshot,
      activatedAt: input.activatedAt ?? null,
      endsAt: input.endsAt ?? null,
      accessGrantId: input.accessGrantId ?? null,
      vantaAcknowledgmentId: input.vantaAcknowledgmentId ?? null,
      nilRosterAcknowledgmentId: input.nilRosterAcknowledgmentId ?? null,
      failureCode: input.failureCode ?? null,
      failureDetail: input.failureDetail ?? null,
      idempotencyKey: input.idempotencyKey,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .returning();
  return inserted;
}
