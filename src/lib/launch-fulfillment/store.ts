import "server-only";

import { and, desc, eq, ilike, ne, sql, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { dbSupportsTransactions, getDb, getWorkerNeonSql } from "@/db/client";
import { athletes, foundingAthletePackages } from "@/db/schema";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import { PROOF_SPRINT } from "@/lib/launch/offer";
import { sqlExclusionAthleteId } from "./operator-athlete-search";
import {
  casePaymentSummary,
  createInitialCaseState,
  deriveLifecycle,
  isCommercialCase,
  normalizeCaseState,
  type AccessPath,
  type ProofSprintCaseState,
} from "./lifecycle";
import { formatCents, type CasePaymentStatus } from "./payments";

const METADATA_KEY = "launchFulfillment";

export interface StoredProofSprintCase {
  packageId: string;
  athleteId: string;
  paymentStatus: string;
  packageStatus: string;
  lifecycle: ReturnType<typeof deriveLifecycle>;
  state: ProofSprintCaseState;
  updatedAt: string;
}

type PackageMetadata = Record<string, unknown> & {
  [METADATA_KEY]?: ProofSprintCaseState;
};

type PackageStatus = (typeof foundingAthletePackages.$inferSelect)["status"];

function asState(value: unknown, athleteId: string): ProofSprintCaseState | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<ProofSprintCaseState>;
  if (raw.athleteId && raw.athleteId !== athleteId) return null;
  return normalizeCaseState(raw, athleteId);
}

function toStored(row: typeof foundingAthletePackages.$inferSelect): StoredProofSprintCase {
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
    updatedAt: row.updatedAt.toISOString(),
  };
}

function packageStatusFor(state: ProofSprintCaseState): PackageStatus {
  const lifecycle = deriveLifecycle(state);
  switch (lifecycle) {
    case "delivered":
      return "completed";
    case "refunded":
      return "cancelled";
    case "in_review":
    case "ready":
      return "active";
    case "awaiting_payment":
      return "reserved";
    default:
      return isCommercialCase(state) && state.appointment ? "reserved" : "offered";
  }
}

function paymentColumnsFor(state: ProofSprintCaseState): {
  paymentStatus: CasePaymentStatus;
  priceCents: number;
  depositAmountCents: number | null;
  offlinePaymentNote: string | null;
} {
  const summary = casePaymentSummary(state);
  if (!isCommercialCase(state)) {
    return {
      paymentStatus: "comped",
      priceCents: 0,
      depositAmountCents: null,
      offlinePaymentNote: "Complimentary team case. No payment is collected.",
    };
  }
  const references = summary.activeEntries
    .filter((entry) => entry.reference)
    .map((entry) => `${entry.kind} ${entry.reference}`)
    .join("; ");
  return {
    paymentStatus: summary.status,
    priceCents: state.priceCents,
    depositAmountCents: summary.status === "deposit_recorded" ? summary.netCents : null,
    offlinePaymentNote: summary.activeEntries.length
      ? `Recorded in person: net ${formatCents(summary.netCents)} of ${formatCents(state.priceCents)}. ${references}`.slice(0, 500)
      : null,
  };
}

export class ProofSprintCaseConflictError extends Error {
  constructor() {
    super("This case changed while you were editing. Reload and try again.");
    this.name = "ProofSprintCaseConflictError";
  }
}

export class ProofSprintReceiptReferenceError extends Error {
  constructor() {
    super(
      "That receipt reference is already recorded on another case. One collection cannot be counted twice.",
    );
    this.name = "ProofSprintReceiptReferenceError";
  }
}

/**
 * Every write that adds a receipt reference takes this transaction lock, so
 * the cross-case duplicate check and the write commit as one step.
 */
const RECEIPT_REFERENCE_LOCK = "athlete-houze:proof-sprint-receipt-references";

/** True when an active payment or refund on another case already uses one of these references. */
function referenceTakenElsewhere(packageId: string, references: readonly string[]): SQL {
  const list = sql.join(
    references.map((reference) => sql`${reference}::text`),
    sql`, `,
  );
  return sql`exists (
    select 1
      from founding_athlete_packages as other
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(other.metadata -> 'launchFulfillment' -> 'payments') = 'array'
             then other.metadata -> 'launchFulfillment' -> 'payments'
             else '[]'::jsonb end
      ) as entry
     where other.package_key = ${PROOF_SPRINT.packageKey}::text
       and other.id <> ${packageId}::uuid
       and entry ->> 'kind' in ('payment', 'refund')
       and upper(regexp_replace(btrim(entry ->> 'reference'), '[[:space:]]+', ' ', 'g')) in (${list})
       and not exists (
         select 1
           from jsonb_array_elements(other.metadata -> 'launchFulfillment' -> 'payments') as correction
          where correction ->> 'kind' = 'void'
            and correction ->> 'voidsEntryId' = entry ->> 'id'
       )
  )`;
}

/**
 * Runs the advisory lock and the guarded update in one transaction. Node uses
 * an interactive transaction; the Workers HTTP driver sends both statements as
 * one non-interactive transaction. Returns whether the update wrote a row.
 */
async function updateUnderReceiptLock(update: SQL): Promise<boolean> {
  const lock = sql`select pg_advisory_xact_lock(hashtext(${RECEIPT_REFERENCE_LOCK}::text))`;
  if (dbSupportsTransactions()) {
    return getDb().transaction(async (tx) => {
      await tx.execute(lock);
      const rows = await tx.execute(update);
      return rows.length > 0;
    });
  }
  const dialect = new PgDialect();
  const neon = getWorkerNeonSql();
  const lockQuery = dialect.sqlToQuery(lock);
  const updateQuery = dialect.sqlToQuery(update);
  const [, updated] = await neon.transaction([
    neon.query(lockQuery.sql, lockQuery.params),
    neon.query(updateQuery.sql, updateQuery.params),
  ]);
  return Array.isArray(updated) && updated.length > 0;
}

/**
 * Opens a case for one athlete on an explicit access path. An existing case is
 * returned unchanged: a complimentary case is never converted into a paid one.
 */
export async function openProofSprintCase(input: {
  athleteId: string;
  accessPath: AccessPath;
  openedBy: string;
  accessNote: string;
  recruitingSessionId?: string | null;
}): Promise<{ created: boolean; stored: StoredProofSprintCase } | null> {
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
    if (existing) return { created: false, stored: toStored(existing) };

    const state = createInitialCaseState({
      athleteId: input.athleteId,
      recruitingSessionId: input.recruitingSessionId ?? null,
      accessPath: input.accessPath,
      openedAt: new Date().toISOString(),
      openedBy: input.openedBy,
      accessNote: input.accessNote,
    });
    const columns = paymentColumnsFor(state);
    const now = new Date();
    const [row] = await db
      .insert(foundingAthletePackages)
      .values({
        athleteId: input.athleteId,
        packageKey: PROOF_SPRINT.packageKey,
        packageName: PROOF_SPRINT.name,
        status: packageStatusFor(state),
        deliverables: [...PROOF_SPRINT.deliverables],
        metadata: { [METADATA_KEY]: state },
        ...columns,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({
        target: [foundingAthletePackages.athleteId, foundingAthletePackages.packageKey],
      })
      .returning();
    if (row) return { created: true, stored: toStored(row) };
    const [raced] = await db
      .select()
      .from(foundingAthletePackages)
      .where(
        and(
          eq(foundingAthletePackages.athleteId, input.athleteId),
          eq(foundingAthletePackages.packageKey, PROOF_SPRINT.packageKey),
        ),
      )
      .limit(1);
    return raced ? { created: false, stored: toStored(raced) } : null;
  }, "proofSprintCase.open");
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

/**
 * Persists case state. Payment and package columns are derived from the
 * ledger, never taken from the caller. When `expectedUpdatedAt` is given, a
 * concurrent edit is refused instead of silently overwritten.
 * `claimReferences` are normalized receipt references this write adds; the
 * write is refused if any is already active on another case.
 */
export async function saveProofSprintCaseState(input: {
  packageId: string;
  state: ProofSprintCaseState;
  expectedUpdatedAt?: string;
  claimReferences?: readonly string[];
}): Promise<StoredProofSprintCase | null> {
  return withSchemaReadiness(async () => {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(foundingAthletePackages)
      .where(eq(foundingAthletePackages.id, input.packageId))
      .limit(1);
    if (!existing) return null;
    if (existing.athleteId !== input.state.athleteId) return null;
    if (
      input.expectedUpdatedAt &&
      existing.updatedAt.toISOString() !== input.expectedUpdatedAt
    ) {
      throw new ProofSprintCaseConflictError();
    }

    const metadata = {
      ...((existing.metadata ?? {}) as PackageMetadata),
      [METADATA_KEY]: input.state,
    };

    const claims = [...new Set(input.claimReferences ?? [])].filter(Boolean);
    if (claims.length > 0) {
      const columns = paymentColumnsFor(input.state);
      const updated = await updateUnderReceiptLock(sql`
        update founding_athlete_packages
           set metadata = ${JSON.stringify(metadata)}::jsonb,
               status = ${packageStatusFor(input.state)}::founding_athlete_package_status,
               payment_status = ${columns.paymentStatus}::founding_athlete_payment_status,
               price_cents = ${columns.priceCents}::integer,
               deposit_amount_cents = ${columns.depositAmountCents}::integer,
               offline_payment_note = ${columns.offlinePaymentNote}::text,
               updated_at = ${new Date().toISOString()}::timestamptz
         where id = ${input.packageId}::uuid
           and date_trunc('milliseconds', updated_at) = ${existing.updatedAt.toISOString()}::timestamptz
           and not ${referenceTakenElsewhere(input.packageId, claims)}
        returning id`);
      if (!updated) {
        const result: unknown = await db.execute(
          sql`select ${referenceTakenElsewhere(input.packageId, claims)} as taken`,
        );
        const rows = (Array.isArray(result) ? result : (result as { rows?: unknown[] }).rows) ?? [];
        if ((rows[0] as { taken?: unknown } | undefined)?.taken === true) {
          throw new ProofSprintReceiptReferenceError();
        }
        throw new ProofSprintCaseConflictError();
      }
      const [saved] = await db
        .select()
        .from(foundingAthletePackages)
        .where(eq(foundingAthletePackages.id, input.packageId))
        .limit(1);
      return saved ? toStored(saved) : null;
    }

    const [row] = await db
      .update(foundingAthletePackages)
      .set({
        metadata,
        status: packageStatusFor(input.state),
        ...paymentColumnsFor(input.state),
        updatedAt: new Date(),
      })
      .where(
        input.expectedUpdatedAt
          ? and(
              eq(foundingAthletePackages.id, input.packageId),
              sql`date_trunc('milliseconds', ${foundingAthletePackages.updatedAt}) = ${existing.updatedAt.toISOString()}::timestamptz`,
            )
          : eq(foundingAthletePackages.id, input.packageId),
      )
      .returning();

    if (!row && input.expectedUpdatedAt) throw new ProofSprintCaseConflictError();
    return row ? toStored(row) : null;
  }, "proofSprintCase.save");
}

export interface OperatorAthleteMatch {
  athleteId: string;
  displayName: string;
  classification: string;
  gradYear: number;
  positionCode: string | null;
  primarySport: string | null;
}

/** Operator-only athlete lookup by display name. Returns no contact details. */
export async function searchAthletesForOperator(
  query: string,
): Promise<OperatorAthleteMatch[]> {
  const term = query.trim().replace(/[%_\\]/g, "");
  if (term.length < 2) return [];
  return withSchemaReadiness(async () => {
    const db = getDb();
    const exclusionId = sqlExclusionAthleteId(DEMO_ATHLETE_ID);
    const nameMatch = ilike(athletes.displayName, `%${term}%`);
    const rows = await db
      .select({
        athleteId: athletes.id,
        displayName: athletes.displayName,
        classification: athletes.classification,
        gradYear: athletes.gradYear,
        positionCode: athletes.positionCode,
        primarySport: athletes.primarySport,
      })
      .from(athletes)
      .where(exclusionId ? and(nameMatch, ne(athletes.id, exclusionId)) : nameMatch)
      .orderBy(athletes.displayName)
      .limit(10);
    return rows;
  }, "proofSprintCase.searchAthletes");
}
