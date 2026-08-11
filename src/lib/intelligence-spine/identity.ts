import { and, eq } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  athleteExternalIdentities,
  athletes,
} from "@/db/schema";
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
      reason: "no_mapping";
    }
  | {
      status: "conflict";
      athleteId: null;
      reason: "athlete_id_mismatch" | "unknown_athlete_id";
      note: string;
    };

/**
 * Resolve external app athlete IDs to canonical Athlete Houze UUIDs.
 * Never merges by name alone.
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

    // Auto-link only when the payload already knows the canonical ID.
    const [created] = await db
      .insert(athleteExternalIdentities)
      .values({
        athleteId: athlete.id,
        sourceApp: input.sourceApp,
        externalAthleteId: input.externalAthleteId,
        status: "linked",
        linkedBy: "report_claim",
        metadata: { autoLinked: true },
      })
      .onConflictDoNothing()
      .returning();

    if (created) {
      return {
        status: "linked",
        athleteId: created.athleteId,
        identityId: created.id,
      };
    }

    // Race: re-read
    return resolveAthleteIdentity(db, {
      sourceApp: input.sourceApp,
      externalAthleteId: input.externalAthleteId,
      claimedAthleteId: input.claimedAthleteId,
    });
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
  },
) {
  const [row] = await db
    .insert(athleteExternalIdentities)
    .values({
      athleteId: input.athleteId,
      sourceApp: input.sourceApp,
      externalAthleteId: input.externalAthleteId,
      status: "linked",
      linkedBy: input.linkedBy,
      linkedByUserId: input.linkedByUserId ?? null,
    })
    .onConflictDoNothing()
    .returning();
  return row ?? null;
}
