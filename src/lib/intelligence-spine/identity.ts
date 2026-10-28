import { and, desc, eq } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  athleteExternalIdentities,
  athletes,
  reviewEvents,
} from "@/db/schema";
import {
  readConsentGrant,
  reconnectWouldResurrectRevokedGrant,
  type ConsentGrant,
} from "@/lib/integrations/partner-access";
import type { SourceApp } from "./contract";

export type IdentityResolution =
  | {
      status: "linked";
      athleteId: string;
      identityId: string;
    }
  | {
      status: "unresolved";
      athleteId: null;
      reason: "no_mapping" | "disconnected";
    }
  | {
      status: "conflict";
      athleteId: null;
      reason: "athlete_id_mismatch" | "unknown_athlete_id";
      note: string;
    };

/**
 * Resolve external app athlete IDs to canonical Athlete Houze UUIDs.
 * Never merges by name alone. Never auto-links from a claimed Houze athleteId.
 */
export async function resolveAthleteIdentity(
  db: DbExecutor,
  input: {
    sourceApp: SourceApp | string;
    externalAthleteId: string;
    claimedAthleteId?: string | null;
  },
): Promise<IdentityResolution> {
  const [mapping] = await db
    .select()
    .from(athleteExternalIdentities)
    .where(
      and(
        eq(athleteExternalIdentities.sourceApp, input.sourceApp),
        eq(
          athleteExternalIdentities.externalAthleteId,
          input.externalAthleteId,
        ),
      ),
    )
    .limit(1);

  if (mapping) {
    if (mapping.status === "disconnected" || mapping.status === "revoked") {
      return {
        status: "unresolved",
        athleteId: null,
        reason: "disconnected",
      };
    }

    if (mapping.status === "conflict" || mapping.status === "review") {
      return {
        status: "conflict",
        athleteId: null,
        reason: "athlete_id_mismatch",
        note:
          mapping.conflictNote ??
          "Identity mapping is in review/conflict state",
      };
    }

    if (
      input.claimedAthleteId &&
      input.claimedAthleteId !== mapping.athleteId
    ) {
      await db
        .update(athleteExternalIdentities)
        .set({
          status: "conflict",
          conflictNote: `Payload athleteId ${input.claimedAthleteId} conflicts with linked ${mapping.athleteId}`,
          updatedAt: new Date(),
        })
        .where(eq(athleteExternalIdentities.id, mapping.id));

      return {
        status: "conflict",
        athleteId: null,
        reason: "athlete_id_mismatch",
        note: `Claimed athleteId does not match linked mapping`,
      };
    }

    return {
      status: "linked",
      athleteId: mapping.athleteId,
      identityId: mapping.id,
    };
  }

  if (input.claimedAthleteId) {
    const [athlete] = await db
      .select({ id: athletes.id })
      .from(athletes)
      .where(eq(athletes.id, input.claimedAthleteId))
      .limit(1);

    if (!athlete) {
      return {
        status: "conflict",
        athleteId: null,
        reason: "unknown_athlete_id",
        note: "Claimed athleteId does not exist",
      };
    }

    // Authenticated reporting alone must not claim an arbitrary Houze athlete.
    // Consented Connect bindings call `linkExternalIdentity` explicitly.
    return {
      status: "unresolved",
      athleteId: null,
      reason: "no_mapping",
    };
  }

  // Unmapped — store for operator review (caller inserts review row if needed).
  return {
    status: "unresolved",
    athleteId: null,
    reason: "no_mapping",
  };
}

export async function linkExternalIdentity(
  db: DbExecutor,
  input: {
    athleteId: string;
    sourceApp: string;
    externalAthleteId: string;
    linkedBy: string;
    linkedByUserId?: string | null;
    consentedAt?: Date | null;
    backfillConsentedAt?: Date | null;
    metadata?: Record<string, unknown>;
  },
) {
  const now = new Date();
  const [row] = await db
    .insert(athleteExternalIdentities)
    .values({
      athleteId: input.athleteId,
      sourceApp: input.sourceApp,
      externalAthleteId: input.externalAthleteId,
      status: "linked",
      linkedBy: input.linkedBy,
      linkedByUserId: input.linkedByUserId ?? null,
      consentedAt: input.consentedAt ?? now,
      backfillConsentedAt: input.backfillConsentedAt ?? null,
      disconnectedAt: null,
      metadata: input.metadata ?? {},
      updatedAt: now,
    })
    .onConflictDoNothing()
    .returning();
  return row ?? null;
}

async function storedPartnerGrant(
  db: DbExecutor,
  athleteId: string,
  sourceApp: string,
): Promise<ConsentGrant | null> {
  const rows = await db
    .select({ metadata: reviewEvents.metadata })
    .from(reviewEvents)
    .where(
      and(
        eq(reviewEvents.athleteId, athleteId),
        eq(reviewEvents.entityType, "partner_consent"),
      ),
    )
    .orderBy(desc(reviewEvents.createdAt))
    .limit(12);
  for (const row of rows) {
    const grant = readConsentGrant(row.metadata);
    if (grant?.sourceApp === sourceApp && grant.athleteId === athleteId) return grant;
  }
  return null;
}

export async function upsertConsentedIdentity(
  db: DbExecutor,
  input: {
    athleteId: string;
    sourceApp: string;
    externalAthleteId: string;
    linkedBy: string;
    linkedByUserId?: string | null;
    backfillConsented?: boolean;
    metadata?: Record<string, unknown>;
  },
): Promise<
  | { ok: true; identityId: string; reconnected: boolean }
  | { ok: false; reason: "athlete_id_mismatch" | "revoked_grant" }
> {
  const existing = await db
    .select()
    .from(athleteExternalIdentities)
    .where(
      and(
        eq(athleteExternalIdentities.sourceApp, input.sourceApp),
        eq(
          athleteExternalIdentities.externalAthleteId,
          input.externalAthleteId,
        ),
      ),
    )
    .limit(1);

  const now = new Date();
  const backfillConsentedAt = input.backfillConsented ? now : null;

  const storedGrant = await storedPartnerGrant(db, input.athleteId, input.sourceApp);
  if (existing[0]) {
    if (
      storedGrant?.status === "revoked" ||
      reconnectWouldResurrectRevokedGrant(existing[0].metadata)
    ) {
      return { ok: false, reason: "revoked_grant" };
    }
    const previouslyDisconnected =
      existing[0].status === "disconnected" || existing[0].status === "revoked";
    if (existing[0].athleteId !== input.athleteId) {
      if (!previouslyDisconnected) {
        await db
          .update(athleteExternalIdentities)
          .set({
            status: "conflict",
            conflictNote: `Connect attempt for athlete ${input.athleteId} conflicts with linked ${existing[0].athleteId}`,
            updatedAt: now,
          })
          .where(eq(athleteExternalIdentities.id, existing[0].id));
        return { ok: false, reason: "athlete_id_mismatch" };
      }
    }

    const reconnected =
      previouslyDisconnected || existing[0].athleteId !== input.athleteId;
    await db
      .update(athleteExternalIdentities)
      .set({
        athleteId: input.athleteId,
        status: "linked",
        linkedBy: input.linkedBy,
        linkedByUserId: input.linkedByUserId ?? existing[0].linkedByUserId,
        consentedAt: now,
        backfillConsentedAt:
          backfillConsentedAt ?? existing[0].backfillConsentedAt,
        disconnectedAt: null,
        conflictNote: null,
        metadata: {
          ...(existing[0].metadata ?? {}),
          ...(input.metadata ?? {}),
          ...(storedGrant?.status === "active" ? { consentGrant: storedGrant } : {}),
        },
        updatedAt: now,
      })
      .where(eq(athleteExternalIdentities.id, existing[0].id));
    return { ok: true, identityId: existing[0].id, reconnected };
  }

  if (storedGrant?.status === "revoked") {
    return { ok: false, reason: "revoked_grant" };
  }
  const inserted = await linkExternalIdentity(db, {
    ...input,
    consentedAt: now,
    backfillConsentedAt,
    metadata: {
      ...(input.metadata ?? {}),
      ...(storedGrant?.status === "active" ? { consentGrant: storedGrant } : {}),
    },
  });
  if (!inserted) {
    return { ok: false, reason: "athlete_id_mismatch" };
  }
  return { ok: true, identityId: inserted.id, reconnected: false };
}

export async function disconnectExternalIdentity(
  db: DbExecutor,
  input: {
    athleteId: string;
    sourceApp: string;
    externalAthleteId?: string;
  },
) {
  const now = new Date();
  const filters = [
    eq(athleteExternalIdentities.athleteId, input.athleteId),
    eq(athleteExternalIdentities.sourceApp, input.sourceApp),
  ];
  if (input.externalAthleteId) {
    filters.push(
      eq(athleteExternalIdentities.externalAthleteId, input.externalAthleteId),
    );
  }
  const rows = await db
    .update(athleteExternalIdentities)
    .set({
      status: "disconnected",
      disconnectedAt: now,
      updatedAt: now,
    })
    .where(and(...filters))
    .returning();
  return rows;
}

export async function touchIdentityLastSync(
  db: DbExecutor,
  input: { sourceApp: string; externalAthleteId: string; at?: Date },
) {
  const now = input.at ?? new Date();
  await db
    .update(athleteExternalIdentities)
    .set({ lastSyncAt: now, updatedAt: now })
    .where(
      and(
        eq(athleteExternalIdentities.sourceApp, input.sourceApp),
        eq(athleteExternalIdentities.externalAthleteId, input.externalAthleteId),
        eq(athleteExternalIdentities.status, "linked"),
      ),
    );
}
