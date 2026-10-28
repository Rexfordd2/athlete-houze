import { and, eq } from "drizzle-orm";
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

async function inTransaction<T>(
  db: DbExecutor,
  write: (tx: DbExecutor) => Promise<T>,
): Promise<T> {
  if (!dbSupportsTransactions()) return write(db);
  const transactional = db as DbExecutor & {
    transaction: (fn: (tx: DbExecutor) => Promise<T>) => Promise<T>;
  };
  return transactional.transaction(write);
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

export async function savePartnerGrant(
  db: DbExecutor,
  input: {
    grant: ConsentGrant;
    createdByUserId: string | null;
  },
): Promise<{ ok: true; version: number } | { ok: false; reason: "conflict" | "unavailable" }> {
  const write = async (tx: DbExecutor) => {
    const currentRows = await tx
      .select()
      .from(partnerConsentGrants)
      .where(
        and(
          eq(partnerConsentGrants.athleteId, input.grant.athleteId),
          eq(partnerConsentGrants.sourceApp, input.grant.sourceApp),
        ),
      );
    const current = authoritativeGrantRow(currentRows);
    const nextVersion = nextGrantVersion(currentRows);
    if (current?.status === "active") {
      const superseded = await tx
        .update(partnerConsentGrants)
        .set({ status: "revoked", revokedAt: new Date(input.grant.consentedAt) })
        .where(
          and(
            eq(partnerConsentGrants.id, current.id),
            eq(partnerConsentGrants.status, "active"),
          ),
        )
        .returning({ id: partnerConsentGrants.id });
      if (superseded.length !== 1) return { ok: false as const, reason: "conflict" as const };
    }
    try {
      await tx.insert(partnerConsentGrants).values({
        id: input.grant.grantId,
        athleteId: input.grant.athleteId,
        sourceApp: input.grant.sourceApp,
        version: nextVersion,
        status: "active",
        evidenceCategories: [...input.grant.evidenceCategories],
        purpose: input.grant.purpose,
        expiresAt: new Date(input.grant.expiresAt),
        historicalBackfill: input.grant.historicalBackfill,
        consentedAt: new Date(input.grant.consentedAt),
        createdByUserId: input.createdByUserId,
      });
    } catch (error) {
      if (!dbSupportsTransactions() && current?.status === "active") {
        await tx
          .update(partnerConsentGrants)
          .set({ status: "active", revokedAt: null })
          .where(eq(partnerConsentGrants.id, current.id));
      }
      throw error;
    }
    await tx.insert(reviewEvents).values({
      entityType: "partner_consent",
      entityId: input.grant.grantId,
      athleteId: input.grant.athleteId,
      eventType: "partner_granted",
      reason: input.grant.purpose,
      reviewerLabel: "consent",
      metadata: { consentGrant: { ...input.grant, version: 1 }, grantVersion: nextVersion },
    });
    return { ok: true as const, version: nextVersion };
  };
  try {
    return await inTransaction(db, write);
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export async function revokePartnerGrant(
  db: DbExecutor,
  input: { athleteId: string; sourceApp: string; now: Date },
): Promise<{ ok: true; grant: ConsentGrant } | { ok: false; reason: "nothing" | "conflict" | "unavailable" }> {
  const write = async (tx: DbExecutor) => {
    const rows = await tx
      .select()
      .from(partnerConsentGrants)
      .where(
        and(
          eq(partnerConsentGrants.athleteId, input.athleteId),
          eq(partnerConsentGrants.sourceApp, input.sourceApp),
        ),
      );
    const chosen = authoritativeGrantRow(rows);
    const current = chosen ? rowToGrant(chosen) : null;
    if (!chosen || !current || current.status !== "active") {
      return { ok: false as const, reason: "nothing" as const };
    }
    const updated = await tx
      .update(partnerConsentGrants)
      .set({ status: "revoked", revokedAt: input.now })
      .where(
        and(
          eq(partnerConsentGrants.id, chosen.id),
          eq(partnerConsentGrants.status, "active"),
        ),
      )
      .returning({ id: partnerConsentGrants.id });
    if (updated.length !== 1) return { ok: false as const, reason: "conflict" as const };
    const grant = revokeConsentGrant(current, input.now);
    await tx.insert(reviewEvents).values({
      entityType: "partner_consent",
      entityId: grant.grantId,
      athleteId: input.athleteId,
      eventType: "partner_revoked",
      reason: "Athlete or guardian revoked partner access",
      reviewerLabel: "consent",
      metadata: { consentGrant: grant },
    });
    return { ok: true as const, grant };
  };
  try {
    return await inTransaction(db, write);
  } catch {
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
