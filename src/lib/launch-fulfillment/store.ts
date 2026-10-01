import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { foundingAthletePackages } from "@/db/schema";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import { PROOF_SPRINT } from "@/lib/launch/offer";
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
