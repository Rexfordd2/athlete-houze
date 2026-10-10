import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { PROOF_SPRINT } from "@/lib/launch/offer";
import { getDb } from "@/db/client";
import { foundingAthletePackages } from "@/db/schema";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import {
  createInitialCaseState,
  deriveLifecycle,
  type ProofSprintCaseState,
} from "./lifecycle";

const METADATA_KEY = "launchFulfillment";

export interface StoredProofSprintCase {
  packageId: string;
  athleteId: string;
  paymentStatus: string;
  packageStatus: string;
  lifecycle: ReturnType<typeof deriveLifecycle>;
  state: ProofSprintCaseState;
}

type PackageMetadata = Record<string, unknown> & {
  [METADATA_KEY]?: ProofSprintCaseState;
};

function asState(value: unknown, athleteId: string): ProofSprintCaseState | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<ProofSprintCaseState>;
  if (raw.athleteId && raw.athleteId !== athleteId) return null;
  const base = createInitialCaseState({ athleteId });
  return {
    ...base,
    ...raw,
    athleteId,
    approvals: { ...base.approvals, ...(raw.approvals ?? {}) },
    reviewScheduling: { ...base.reviewScheduling, ...(raw.reviewScheduling ?? {}) },
    taskCompletion: { ...base.taskCompletion, ...(raw.taskCompletion ?? {}) },
  };
}

function toStored(
  row: {
    id: string;
    athleteId: string;
    paymentStatus: string;
    status: string;
    metadata: unknown;
  },
): StoredProofSprintCase {
  const metadata = (row.metadata ?? {}) as PackageMetadata;
  const state =
    asState(metadata[METADATA_KEY], row.athleteId) ??
    createInitialCaseState({ athleteId: row.athleteId });
  return {
    packageId: row.id,
    athleteId: row.athleteId,
    paymentStatus: row.paymentStatus,
    packageStatus: row.status,
    lifecycle: deriveLifecycle(state),
    state,
  };
}

export async function ensureComplimentaryProofSprintCase(input: {
  athleteId: string;
  recruitingSessionId?: string | null;
  intakeCompletedAt?: string | null;
  consentCompletedAt?: string | null;
}): Promise<StoredProofSprintCase | null> {
  return withSchemaReadiness(async () => {
    const db = getDb();
    const packageKey = PROOF_SPRINT.packageKey;
    const now = new Date();
    const [existing] = await db
      .select()
      .from(foundingAthletePackages)
      .where(
        and(
          eq(foundingAthletePackages.athleteId, input.athleteId),
          eq(foundingAthletePackages.packageKey, packageKey),
        ),
      )
      .limit(1);

    const initial = createInitialCaseState({
      athleteId: input.athleteId,
      recruitingSessionId: input.recruitingSessionId,
      intakeCompletedAt: input.intakeCompletedAt ?? now.toISOString(),
      consentCompletedAt: input.consentCompletedAt ?? now.toISOString(),
      accessPath: "complimentary_team",
    });

    if (existing) {
      const current = toStored(existing);
      const merged: ProofSprintCaseState = {
        ...current.state,
        recruitingSessionId:
          input.recruitingSessionId ?? current.state.recruitingSessionId,
        intakeCompletedAt:
          current.state.intakeCompletedAt ?? initial.intakeCompletedAt,
        consentCompletedAt:
          current.state.consentCompletedAt ?? initial.consentCompletedAt,
      };
      const metadata = {
        ...((existing.metadata ?? {}) as PackageMetadata),
        [METADATA_KEY]: merged,
      };
      await db
        .update(foundingAthletePackages)
        .set({
          metadata,
          deliverables: [...PROOF_SPRINT.deliverables],
          updatedAt: now,
        })
        .where(eq(foundingAthletePackages.id, existing.id));
      return {
        packageId: existing.id,
        athleteId: existing.athleteId,
        paymentStatus: existing.paymentStatus,
        packageStatus: existing.status,
        lifecycle: deriveLifecycle(merged),
        state: merged,
      };
    }

    const [row] = await db
      .insert(foundingAthletePackages)
      .values({
        athleteId: input.athleteId,
        packageKey,
        packageName: PROOF_SPRINT.name,
        priceCents: 0,
        paymentStatus: "comped",
        status: "offered",
        deliverables: [...PROOF_SPRINT.deliverables],
        metadata: { [METADATA_KEY]: initial },
      })
      .returning();

    if (!row) return null;
    return toStored(row);
  }, "proofSprintCase.ensure");
}

/**
 * Operator-only service. Free scans do not create packages automatically.
 * Never rewrite a grandfathered complimentary case into a sale.
 */
export async function createPendingCommercialProofSprintCase(input: {
  athleteId: string;
}): Promise<StoredProofSprintCase | null> {
  return withSchemaReadiness(async () => {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(foundingAthletePackages)
      .where(and(
        eq(foundingAthletePackages.athleteId, input.athleteId),
        eq(foundingAthletePackages.packageKey, PROOF_SPRINT.packageKey),
      ))
      .limit(1);
    if (existing) {
      const current = toStored(existing);
      if (existing.paymentStatus === "comped" || current.state.accessPath !== "commercial_reservation") {
        throw new Error("Existing complimentary case cannot be converted to a paid case.");
      }
      return current;
    }

    const state = createInitialCaseState({
      athleteId: input.athleteId,
      accessPath: "commercial_reservation",
    });
    const [inserted] = await db.insert(foundingAthletePackages)
      .values({
        athleteId: input.athleteId,
        packageKey: PROOF_SPRINT.packageKey,
        packageName: PROOF_SPRINT.name,
        priceCents: PROOF_SPRINT.priceCents,
        status: "offered",
        paymentStatus: "not_collected",
        deliverables: [...PROOF_SPRINT.deliverables],
        metadata: { [METADATA_KEY]: state },
      })
      .onConflictDoNothing()
      .returning();
    if (inserted) return toStored(inserted);
    const [raced] = await db.select().from(foundingAthletePackages)
      .where(and(
        eq(foundingAthletePackages.athleteId, input.athleteId),
        eq(foundingAthletePackages.packageKey, PROOF_SPRINT.packageKey),
      )).limit(1);
    if (!raced) return null;
    const current = toStored(raced);
    if (raced.paymentStatus === "comped" || current.state.accessPath !== "commercial_reservation") {
      throw new Error("Existing complimentary case cannot be converted to a paid case.");
    }
    return current;
  }, "proofSprintCase.createCommercial");
}

const OFFLINE_REFERENCE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{5,63}$/;

export type ProofSprintOfflineMethod = "cash" | "card_present" | "bank_transfer";

/**
 * Records an external, in-person payment declared and verified by an
 * authenticated operator. This does not perform settlement or confer app
 * access; the external receipt must still reconcile with the ledger.
 * Idempotent for the exact same reference on the same package.
 */
export async function recordProofSprintOfflinePayment(input: {
  athleteId: string;
  amountCents: number;
  method: ProofSprintOfflineMethod;
  reference: string;
  recordedBy: string;
}): Promise<StoredProofSprintCase> {
  const reference = input.reference.trim();
  if (!OFFLINE_REFERENCE_PATTERN.test(reference)) {
    throw new Error("Receipt reference must be 6-64 non-sensitive letters, numbers, - or _.");
  }
  if (input.amountCents !== PROOF_SPRINT.priceCents) {
    throw new Error("Receipt amount must exactly match the $150 Proof Sprint price.");
  }
  if (!["cash", "card_present", "bank_transfer"].includes(input.method)) {
    throw new Error("Unsupported in-person payment method.");
  }
  return withSchemaReadiness(async () => {
    const db = getDb();
    const [existing] = await db.select().from(foundingAthletePackages)
      .where(and(
        eq(foundingAthletePackages.athleteId, input.athleteId),
        eq(foundingAthletePackages.packageKey, PROOF_SPRINT.packageKey),
      ))
      .limit(1);
    if (!existing || existing.packageKey !== PROOF_SPRINT.packageKey) {
      throw new Error("Paid Proof Sprint case not found.");
    }
    const state = toStored(existing);
    if (
      state.state.accessPath !== "commercial_reservation" ||
      existing.priceCents !== PROOF_SPRINT.priceCents ||
      existing.status === "cancelled"
    ) {
      throw new Error("Case is not eligible for paid recording.");
    }
    const metadata = (existing.metadata ?? {}) as PackageMetadata;
    const oldReceipt = metadata.offlineProofSprintReceipt as { reference?: string } | undefined;
    if (existing.paymentStatus === "paid_offline") {
      if (oldReceipt?.reference === reference) return state;
      throw new Error("A different in-person payment is already recorded. Review manually.");
    }
    if (existing.paymentStatus !== "not_collected") {
      throw new Error("This case does not accept a new payment record.");
    }
    const now = new Date();
    const receipt = {
      reference,
      method: input.method,
      amountCents: PROOF_SPRINT.priceCents,
      recordedBy: input.recordedBy,
      recordedAt: now.toISOString(),
      source: "operator_attested_in_person",
    };
    const [updated] = await db.update(foundingAthletePackages)
      .set({
        paymentStatus: "paid_offline",
        offlinePaymentNote: "In-person receipt reference stored in protected package metadata.",
        metadata: { ...metadata, offlineProofSprintReceipt: receipt },
        updatedAt: now,
      })
      .where(and(
        eq(foundingAthletePackages.id, existing.id),
        eq(foundingAthletePackages.paymentStatus, "not_collected"),
      ))
      .returning();
    if (updated) return toStored(updated);
    throw new Error("Payment was updated concurrently. Reload and reconcile manually.");
  }, "proofSprintCase.offlinePayment");
}

/**
 * Operator-attested refund. Marks the commercial package refunded and is
 * idempotent for the same reference. Does not charge or credit a card —
 * that settlement remains outside this system.
 */
export async function recordProofSprintRefund(input: {
  athleteId: string;
  reference: string;
  recordedBy: string;
  note?: string;
}): Promise<StoredProofSprintCase> {
  const reference = input.reference.trim();
  if (!OFFLINE_REFERENCE_PATTERN.test(reference)) {
    throw new Error("Refund reference must be 6-64 non-sensitive letters, numbers, - or _.");
  }
  return withSchemaReadiness(async () => {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(foundingAthletePackages)
      .where(
        and(
          eq(foundingAthletePackages.athleteId, input.athleteId),
          eq(foundingAthletePackages.packageKey, PROOF_SPRINT.packageKey),
        ),
      )
      .limit(1);
    if (!existing || existing.packageKey !== PROOF_SPRINT.packageKey) {
      throw new Error("Paid Proof Sprint case not found.");
    }
    const state = toStored(existing);
    if (state.state.accessPath !== "commercial_reservation") {
      throw new Error("Case is not a commercial reservation eligible for refund.");
    }
    const metadata = (existing.metadata ?? {}) as PackageMetadata;
    const oldRefund = metadata.offlineProofSprintRefund as
      | { reference?: string }
      | undefined;
    if (existing.paymentStatus === "refunded") {
      if (oldRefund?.reference === reference) return state;
      throw new Error("A different refund is already recorded. Review manually.");
    }
    if (existing.paymentStatus !== "paid_offline") {
      throw new Error("Only paid_offline cases can be marked refunded.");
    }
    const now = new Date();
    const refund = {
      reference,
      recordedBy: input.recordedBy,
      recordedAt: now.toISOString(),
      note: input.note?.trim() || null,
      source: "operator_attested_refund",
    };
    const [updated] = await db
      .update(foundingAthletePackages)
      .set({
        paymentStatus: "refunded",
        metadata: { ...metadata, offlineProofSprintRefund: refund },
        updatedAt: now,
      })
      .where(
        and(
          eq(foundingAthletePackages.id, existing.id),
          eq(foundingAthletePackages.paymentStatus, "paid_offline"),
        ),
      )
      .returning();
    if (updated) return toStored(updated);
    throw new Error("Refund was updated concurrently. Reload and reconcile manually.");
  }, "proofSprintCase.refund");
}

export async function getProofSprintCaseForAthlete(
  athleteId: string,
): Promise<StoredProofSprintCase | null> {
  return withSchemaReadiness(async () => {
    const db = getDb();
    const [row] = await db
      .select()
      .from(foundingAthletePackages)
      .where(
        and(
          eq(foundingAthletePackages.athleteId, athleteId),
          eq(foundingAthletePackages.packageKey, PROOF_SPRINT.packageKey),
        ),
      )
      .limit(1);
    return row ? toStored(row) : null;
  }, "proofSprintCase.getByAthlete");
}

export async function listProofSprintCases(): Promise<StoredProofSprintCase[]> {
  return withSchemaReadiness(async () => {
    const db = getDb();
    const rows = await db
      .select()
      .from(foundingAthletePackages)
      .where(eq(foundingAthletePackages.packageKey, PROOF_SPRINT.packageKey))
      .orderBy(desc(foundingAthletePackages.updatedAt));
    return rows.map(toStored);
  }, "proofSprintCase.list");
}

export async function saveProofSprintCaseState(input: {
  packageId: string;
  state: ProofSprintCaseState;
  paymentStatus?: "comped" | "not_collected";
  packageStatus?: "offered" | "active" | "completed";
}): Promise<StoredProofSprintCase | null> {
  return withSchemaReadiness(async () => {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(foundingAthletePackages)
      .where(eq(foundingAthletePackages.id, input.packageId))
      .limit(1);
    if (!existing) return null;

    const lifecycle = deriveLifecycle(input.state);
    const mappedStatus =
      input.packageStatus ??
      (lifecycle === "delivered"
        ? "completed"
        : lifecycle === "in_review" || lifecycle === "ready"
          ? "active"
          : "offered");

    const metadata = {
      ...((existing.metadata ?? {}) as PackageMetadata),
      [METADATA_KEY]: input.state,
    };

    const [row] = await db
      .update(foundingAthletePackages)
      .set({
        metadata,
        paymentStatus: input.paymentStatus ?? existing.paymentStatus,
        status: mappedStatus,
        updatedAt: new Date(),
      })
      .where(eq(foundingAthletePackages.id, input.packageId))
      .returning();

    return row ? toStored(row) : null;
  }, "proofSprintCase.save");
}
