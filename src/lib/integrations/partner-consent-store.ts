import { and, eq, sql } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { dbSupportsTransactions } from "@/db/client";
import { partnerConsentGrants, reviewEvents } from "@/db/schema";
import {
  readConsentGrant,
  revokeConsentGrant,
  type ConsentGrant,
} from "./partner-access";

export type AuthoritativeGrant =
  | { ok: true; recorded: false }
  | { ok: true; recorded: true; grant: ConsentGrant }
  | { ok: false; reason: "unavailable" };

export function authoritativeGrantRow<T extends { version: number }>(rows: readonly T[]): T | null {
  let best: T | null = null;
  for (const row of rows) {
    if (!best || row.version > best.version) best = row;
  }
  return best;
}

export function nextGrantVersion(rows: readonly { version: number }[]): number {
  return (authoritativeGrantRow(rows)?.version ?? 0) + 1;
}

/**
 * postgres.js uses an interactive transaction. Neon HTTP has no interactive
 * transaction, so that runtime sends one statement. Sequential writes are not used.
 */
export function consentMutationMode(
  env: Record<string, string | undefined> = process.env,
): "interactive" | "single_statement" {
  return dbSupportsTransactions(env) ? "interactive" : "single_statement";
}

export type ConsentGrantTx = {
  list(
    athleteId: string,
    sourceApp: string,
  ): Promise<
    Array<{
      id: string;
      version: number;
      status: string;
      athleteId?: string;
      sourceApp?: string;
      evidenceCategories?: string[];
      purpose?: string;
      expiresAt?: string;
      historicalBackfill?: boolean;
      consentedAt?: string;
    }>
  >;
  supersede(id: string, revokedAt: Date): Promise<number>;
  insertGrant(row: {
    id: string;
    athleteId: string;
    sourceApp: string;
    version: number;
    evidenceCategories: string[];
    purpose: string;
    expiresAt: Date;
    historicalBackfill: boolean;
    consentedAt: Date;
    createdByUserId: string | null;
  }): Promise<void>;
  insertAudit(row: {
    grantId: string;
    athleteId: string;
    eventType: "partner_granted" | "partner_revoked";
    reason: string;
    metadata: Record<string, unknown>;
  }): Promise<void>;
};

class ConsentWriteConflict extends Error {}

export async function writeGrantReplacement(
  tx: ConsentGrantTx,
  input: { grant: ConsentGrant; createdByUserId: string | null },
): Promise<{ ok: true; version: number } | { ok: false; reason: "conflict" }> {
  const currentRows = await tx.list(input.grant.athleteId, input.grant.sourceApp);
  const current = authoritativeGrantRow(currentRows);
  const version = nextGrantVersion(currentRows);
  if (current?.status === "active") {
    const superseded = await tx.supersede(current.id, new Date(input.grant.consentedAt));
    if (superseded !== 1) return { ok: false, reason: "conflict" };
  }
  await tx.insertGrant({
    id: input.grant.grantId,
    athleteId: input.grant.athleteId,
    sourceApp: input.grant.sourceApp,
    version,
    evidenceCategories: [...input.grant.evidenceCategories],
    purpose: input.grant.purpose,
    expiresAt: new Date(input.grant.expiresAt),
    historicalBackfill: input.grant.historicalBackfill,
    consentedAt: new Date(input.grant.consentedAt),
    createdByUserId: input.createdByUserId,
  });
  await tx.insertAudit({
    grantId: input.grant.grantId,
    athleteId: input.grant.athleteId,
    eventType: "partner_granted",
    reason: input.grant.purpose,
    metadata: { consentGrant: { ...input.grant, version: 1 }, grantVersion: version },
  });
  return { ok: true, version };
}

export async function writeGrantRevocation(
  tx: ConsentGrantTx,
  input: { athleteId: string; sourceApp: string; now: Date },
): Promise<{ ok: true; grant: ConsentGrant } | { ok: false; reason: "nothing" | "conflict" }> {
  const rows = await tx.list(input.athleteId, input.sourceApp);
  const chosen = authoritativeGrantRow(rows);
  if (!chosen || chosen.status !== "active") return { ok: false, reason: "nothing" };
  if (!chosen.evidenceCategories || !chosen.purpose || !chosen.expiresAt || !chosen.consentedAt) {
    throw new Error("consent grant row is incomplete");
  }
  const updated = await tx.supersede(chosen.id, input.now);
  if (updated !== 1) return { ok: false, reason: "conflict" };
  const grant = revokeConsentGrant(
    {
      version: 1,
      grantId: chosen.id,
      sourceApp: input.sourceApp as ConsentGrant["sourceApp"],
      athleteId: input.athleteId,
      evidenceCategories: chosen.evidenceCategories as ConsentGrant["evidenceCategories"],
      purpose: chosen.purpose,
      expiresAt: chosen.expiresAt,
      historicalBackfill: chosen.historicalBackfill === true,
      consentedAt: chosen.consentedAt,
      status: "active",
      revokedAt: null,
    },
    input.now,
  );
  await tx.insertAudit({
    grantId: chosen.id,
    athleteId: input.athleteId,
    eventType: "partner_revoked",
    reason: "Athlete or guardian revoked partner access",
    metadata: { consentGrant: grant },
  });
  return { ok: true, grant };
}

type GrantRow = typeof partnerConsentGrants.$inferSelect;

function isoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function rowToGrant(row: GrantRow): ConsentGrant | null {
  const expiresAt = isoTimestamp(row.expiresAt);
  const consentedAt = isoTimestamp(row.consentedAt);
  if (Number.isNaN(new Date(expiresAt).getTime()) || Number.isNaN(new Date(consentedAt).getTime())) {
    return null;
  }
  if (row.status !== "active" && row.status !== "revoked") return null;
  return readConsentGrant({
    consentGrant: {
      version: 1,
      grantId: row.id,
      sourceApp: row.sourceApp,
      athleteId: row.athleteId,
      evidenceCategories: row.evidenceCategories,
      purpose: row.purpose,
      expiresAt,
      historicalBackfill: row.historicalBackfill,
      consentedAt,
      status: row.status,
      revokedAt: row.revokedAt ? isoTimestamp(row.revokedAt) : null,
    },
  });
}

/** Highest version for this athlete and provider. An empty result is a successful absence. */
export async function readAuthoritativePartnerGrant(
  db: DbExecutor,
  athleteId: string,
  sourceApp: string,
): Promise<AuthoritativeGrant> {
  try {
    const rows = await db
      .select()
      .from(partnerConsentGrants)
      .where(
        and(
          eq(partnerConsentGrants.athleteId, athleteId),
          eq(partnerConsentGrants.sourceApp, sourceApp),
        ),
      );
    const chosen = authoritativeGrantRow(rows);
    const grant = chosen ? rowToGrant(chosen) : null;
    if (!chosen) return { ok: true, recorded: false };
    if (!grant) return { ok: false, reason: "unavailable" };
    return { ok: true, recorded: true, grant };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

function statementRows(result: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(result)) return result as Array<Record<string, unknown>>;
  const rows = (result as { rows?: unknown[] } | null)?.rows;
  return Array.isArray(rows) ? (rows as Array<Record<string, unknown>>) : [];
}

function drizzleGrantTx(tx: DbExecutor): ConsentGrantTx {
  return {
    async list(athleteId, sourceApp) {
      const rows = await tx
        .select()
        .from(partnerConsentGrants)
        .where(
          and(
            eq(partnerConsentGrants.athleteId, athleteId),
            eq(partnerConsentGrants.sourceApp, sourceApp),
          ),
        );
      return rows.map((row) => ({
        id: row.id,
        version: row.version,
        status: row.status,
        athleteId: row.athleteId,
        sourceApp: row.sourceApp,
        evidenceCategories: row.evidenceCategories,
        purpose: row.purpose,
        expiresAt: isoTimestamp(row.expiresAt),
        historicalBackfill: row.historicalBackfill,
        consentedAt: isoTimestamp(row.consentedAt),
      }));
    },
    async supersede(id, revokedAt) {
      const updated = await tx
        .update(partnerConsentGrants)
        .set({ status: "revoked", revokedAt })
        .where(and(eq(partnerConsentGrants.id, id), eq(partnerConsentGrants.status, "active")))
        .returning({ id: partnerConsentGrants.id });
      return updated.length;
    },
    async insertGrant(row) {
      await tx.insert(partnerConsentGrants).values({
        id: row.id,
        athleteId: row.athleteId,
        sourceApp: row.sourceApp,
        version: row.version,
        status: "active",
        evidenceCategories: row.evidenceCategories,
        purpose: row.purpose,
        expiresAt: row.expiresAt,
        historicalBackfill: row.historicalBackfill,
        consentedAt: row.consentedAt,
        createdByUserId: row.createdByUserId,
      });
    },
    async insertAudit(row) {
      await tx.insert(reviewEvents).values({
        entityType: "partner_consent",
        entityId: row.grantId,
        athleteId: row.athleteId,
        eventType: row.eventType,
        reason: row.reason,
        reviewerLabel: "consent",
        metadata: row.metadata,
      });
    },
  };
}

type StatementDb = DbExecutor & {
  execute: (query: ReturnType<typeof sql>) => Promise<unknown>;
  transaction?: (fn: (tx: DbExecutor) => Promise<unknown>) => Promise<unknown>;
};

function saveGrantStatement(input: { grant: ConsentGrant; createdByUserId: string | null }) {
  const categories = JSON.stringify(input.grant.evidenceCategories);
  const lockKey = `partner-consent:${input.grant.athleteId}:${input.grant.sourceApp}`;
  return sql`
    WITH locked AS (
      SELECT pg_advisory_xact_lock(hashtext(${lockKey})) AS locked
    ),
    current_rows AS (
      SELECT g.id, g.version, g.status
      FROM partner_consent_grants g
      WHERE g.athlete_id = ${input.grant.athleteId}::uuid
        AND g.source_app = ${input.grant.sourceApp}
        AND EXISTS (SELECT 1 FROM locked)
      FOR UPDATE
    ),
    supersede AS (
      UPDATE partner_consent_grants
      SET status = 'revoked', revoked_at = ${input.grant.consentedAt}::timestamptz
      WHERE id = (
        SELECT id FROM current_rows WHERE status = 'active' ORDER BY version DESC LIMIT 1
      )
      AND status = 'active'
      RETURNING id
    ),
    inserted AS (
      INSERT INTO partner_consent_grants (
        id, athlete_id, source_app, version, status, evidence_categories, purpose,
        expires_at, historical_backfill, consented_at, created_by_user_id
      )
      SELECT
        ${input.grant.grantId}::uuid,
        ${input.grant.athleteId}::uuid,
        ${input.grant.sourceApp},
        COALESCE((SELECT MAX(version) FROM current_rows), 0) + 1,
        'active',
        ${categories}::jsonb,
        ${input.grant.purpose},
        ${input.grant.expiresAt}::timestamptz,
        ${input.grant.historicalBackfill},
        ${input.grant.consentedAt}::timestamptz,
        ${input.createdByUserId}::uuid
      RETURNING id, version
    ),
    audited AS (
      INSERT INTO review_events (
        entity_type, entity_id, athlete_id, event_type, reason, reviewer_label, metadata
      )
      SELECT
        'partner_consent',
        inserted.id,
        ${input.grant.athleteId}::uuid,
        'partner_granted',
        ${input.grant.purpose},
        'consent',
        jsonb_build_object('grantVersion', inserted.version, 'sourceApp', ${input.grant.sourceApp})
      FROM inserted
      RETURNING id
    )
    SELECT inserted.version AS version,
      (1 / CASE
        WHEN (SELECT count(*) FROM audited) = 1 AND (SELECT count(*) FROM inserted) = 1 THEN 1
        ELSE 0
      END) AS audit_guard
    FROM inserted
  `;
}

function revokeGrantStatement(input: { athleteId: string; sourceApp: string; now: Date }) {
  const lockKey = `partner-consent:${input.athleteId}:${input.sourceApp}`;
  return sql`
    WITH locked AS (
      SELECT pg_advisory_xact_lock(hashtext(${lockKey})) AS locked
    ),
    chosen AS (
      SELECT g.id
      FROM partner_consent_grants g
      WHERE g.athlete_id = ${input.athleteId}::uuid
        AND g.source_app = ${input.sourceApp}
        AND g.status = 'active'
        AND EXISTS (SELECT 1 FROM locked)
      ORDER BY g.version DESC
      LIMIT 1
      FOR UPDATE
    ),
    updated AS (
      UPDATE partner_consent_grants
      SET status = 'revoked', revoked_at = ${input.now.toISOString()}::timestamptz
      WHERE id = (SELECT id FROM chosen)
        AND status = 'active'
      RETURNING id, athlete_id, source_app, evidence_categories, purpose, expires_at,
        historical_backfill, consented_at, revoked_at, status
    ),
    audited AS (
      INSERT INTO review_events (
        entity_type, entity_id, athlete_id, event_type, reason, reviewer_label, metadata
      )
      SELECT
        'partner_consent',
        updated.id,
        updated.athlete_id,
        'partner_revoked',
        'Athlete or guardian revoked partner access',
        'consent',
        jsonb_build_object('sourceApp', updated.source_app, 'status', 'revoked')
      FROM updated
      RETURNING id
    )
    SELECT updated.id AS id,
      (1 / CASE
        WHEN (SELECT count(*) FROM audited) = 1 AND (SELECT count(*) FROM updated) = 1 THEN 1
        ELSE 0
      END) AS audit_guard
    FROM updated
  `;
}

export async function savePartnerGrant(
  db: DbExecutor,
  input: {
    grant: ConsentGrant;
    createdByUserId: string | null;
  },
): Promise<{ ok: true; version: number } | { ok: false; reason: "conflict" | "unavailable" }> {
  const runner = db as StatementDb;
  try {
    if (consentMutationMode() === "single_statement") {
      if (typeof runner.execute !== "function") return { ok: false, reason: "unavailable" };
      const rows = statementRows(await runner.execute(saveGrantStatement(input)));
      const version = Number(rows[0]?.version);
      if (!Number.isInteger(version) || version < 1) return { ok: false, reason: "unavailable" };
      return { ok: true, version };
    }
    if (typeof runner.transaction !== "function") return { ok: false, reason: "unavailable" };
    return await runner.transaction(async (tx) => {
      const result = await writeGrantReplacement(drizzleGrantTx(tx), input);
      if (!result.ok) throw new ConsentWriteConflict();
      return result;
    }) as { ok: true; version: number };
  } catch (error) {
    if (error instanceof ConsentWriteConflict) return { ok: false, reason: "conflict" };
    return { ok: false, reason: "unavailable" };
  }
}

export async function revokePartnerGrant(
  db: DbExecutor,
  input: { athleteId: string; sourceApp: string; now: Date },
): Promise<{ ok: true; grant: ConsentGrant } | { ok: false; reason: "nothing" | "conflict" | "unavailable" }> {
  const runner = db as StatementDb;
  try {
    if (consentMutationMode() === "single_statement") {
      if (typeof runner.execute !== "function") return { ok: false, reason: "unavailable" };
      const rows = statementRows(await runner.execute(revokeGrantStatement(input)));
      if (rows.length === 0) return { ok: false, reason: "nothing" };
      const grant = readConsentGrant({
        consentGrant: {
          version: 1,
          grantId: String(rows[0]?.id),
          sourceApp: input.sourceApp,
          athleteId: input.athleteId,
          evidenceCategories: [],
          purpose: "revoked",
          expiresAt: input.now.toISOString(),
          historicalBackfill: false,
          consentedAt: input.now.toISOString(),
          status: "revoked",
          revokedAt: input.now.toISOString(),
        },
      });
      if (!grant) return { ok: false, reason: "unavailable" };
      return { ok: true, grant };
    }
    if (typeof runner.transaction !== "function") return { ok: false, reason: "unavailable" };
    return await runner.transaction(async (tx) => {
      const result = await writeGrantRevocation(drizzleGrantTx(tx), input);
      if (!result.ok && result.reason === "conflict") throw new ConsentWriteConflict();
      return result;
    }) as { ok: true; grant: ConsentGrant } | { ok: false; reason: "nothing" };
  } catch (error) {
    if (error instanceof ConsentWriteConflict) return { ok: false, reason: "conflict" };
    return { ok: false, reason: "unavailable" };
  }
}

/** Every grant for the selected athlete. Highest version wins per provider. */
export async function readAthletePartnerGrants(
  db: DbExecutor,
  athleteId: string,
): Promise<{ ok: true; grants: ConsentGrant[] } | { ok: false; reason: "unavailable" }> {
  try {
    const rows = await db
      .select()
      .from(partnerConsentGrants)
      .where(eq(partnerConsentGrants.athleteId, athleteId));
    const bySource = new Map<string, GrantRow[]>();
    for (const row of rows) {
      const group = bySource.get(row.sourceApp) ?? [];
      group.push(row);
      bySource.set(row.sourceApp, group);
    }
    const grants: ConsentGrant[] = [];
    for (const group of bySource.values()) {
      const chosen = authoritativeGrantRow(group);
      const grant = chosen ? rowToGrant(chosen) : null;
      if (!grant) return { ok: false, reason: "unavailable" };
      grants.push(grant);
    }
    return { ok: true, grants };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
