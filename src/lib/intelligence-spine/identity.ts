import { and, eq } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { athleteExternalIdentities, athletes } from "@/db/schema";
import { readAuthoritativePartnerGrant } from "@/lib/integrations/partner-consent-store";
import {
  readConsentGrant,
  reconnectWouldResurrectRevokedGrant,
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

/** A disconnected external id stays with its athlete. Moving it requires a separate transfer. */
export function externalIdentityTransferAllowed(
  existingAthleteId: string,
  requestedAthleteId: string,
): boolean {
  return existingAthleteId === requestedAthleteId;
}

function metadataGrantBlocksReconnect(metadata: unknown, now: Date): boolean {
  if (reconnectWouldResurrectRevokedGrant(metadata)) return true;
  const grant = readConsentGrant(metadata);
  if (!grant || grant.status !== "active") return false;
  return new Date(grant.expiresAt).getTime() <= now.getTime();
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
  | { ok: false; reason: "athlete_id_mismatch" | "revoked_grant" | "consent_store_unavailable" }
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
  const lookup = await readAuthoritativePartnerGrant(db, input.athleteId, input.sourceApp);
  if (!lookup.ok) return { ok: false, reason: "consent_store_unavailable" };
  const grantBlocks =
    lookup.recorded &&
    (lookup.grant.status !== "active" ||
      new Date(lookup.grant.expiresAt).getTime() <= now.getTime());

  if (existing[0]) {
    if (!externalIdentityTransferAllowed(existing[0].athleteId, input.athleteId)) {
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
    if (grantBlocks || metadataGrantBlocksReconnect(existing[0].metadata, now)) {
      return { ok: false, reason: "revoked_grant" };
    }

    const reconnected =
      existing[0].status === "disconnected" || existing[0].status === "revoked";
    await db
      .update(athleteExternalIdentities)
      .set({
        athleteId: existing[0].athleteId,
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
        },
        updatedAt: now,
      })
      .where(eq(athleteExternalIdentities.id, existing[0].id));
    return { ok: true, identityId: existing[0].id, reconnected };
  }

  if (grantBlocks) return { ok: false, reason: "revoked_grant" };
  const inserted = await linkExternalIdentity(db, {
    ...input,
    consentedAt: now,
    backfillConsentedAt,
    metadata: input.metadata ?? {},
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
