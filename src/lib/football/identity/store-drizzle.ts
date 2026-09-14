import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  recruitingFootballIdentityProfiles,
  recruitingFootballIdentityRatings,
} from "@/db/schema/football-identity";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import {
  applyFootballIdentitySave,
  assertFootballIdentityOwner,
  normalizeFootballIdentityOwner,
} from "./service";
import type {
  FootballIdentityOwner,
  FootballIdentityProfile,
  FootballIdentityRating,
  SaveFootballIdentityInput,
} from "./types";
import type { FootballIdentityStore } from "./store.types";
import { FOOTBALL_TAXONOMY_VERSION } from "../taxonomy-v1";
import { FOOTBALL_IDENTITY_PROFILE_VERSION } from "./types";
import { parseFootballPositionId } from "../taxonomy-v1";
import {
  isFootballIdentityEvidenceState,
  parseFootballIdentityRating,
} from "./types";

function toIso(value: Date | string | null | undefined): string {
  if (!value) return new Date(0).toISOString();
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapProfile(
  row: typeof recruitingFootballIdentityProfiles.$inferSelect,
  ratings: Array<typeof recruitingFootballIdentityRatings.$inferSelect>,
): FootballIdentityProfile {
  const mappedRatings: FootballIdentityRating[] = ratings
    .map((rating) => {
      const value = parseFootballIdentityRating(rating.rating);
      if (value == null || !isFootballIdentityEvidenceState(rating.evidenceState)) return null;
      return {
        taxonomyKey: rating.taxonomyKey,
        rating: value,
        evidenceState: rating.evidenceState,
        updatedAt: toIso(rating.updatedAt),
      };
    })
    .filter((row): row is FootballIdentityRating => Boolean(row));

  return {
    id: row.id,
    athleteId: row.athleteId,
    sessionId: row.recruitingSessionId,
    primaryPosition: parseFootballPositionId(row.primaryPosition),
    secondaryPositions: Array.isArray(row.secondaryPositionsJson)
      ? row.secondaryPositionsJson
          .map((value) => parseFootballPositionId(value))
          .filter((value): value is NonNullable<typeof value> => Boolean(value))
      : [],
    includeSpecialTeams: Boolean(row.includeSpecialTeams),
    taxonomyVersion: FOOTBALL_TAXONOMY_VERSION,
    profileVersion: FOOTBALL_IDENTITY_PROFILE_VERSION,
    ratings: mappedRatings,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

export function createDrizzleFootballIdentityStore(): FootballIdentityStore {
  return {
    async getById(id) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .select()
          .from(recruitingFootballIdentityProfiles)
          .where(eq(recruitingFootballIdentityProfiles.id, id))
          .limit(1);
        if (!row) return null;
        const ratings = await db
          .select()
          .from(recruitingFootballIdentityRatings)
          .where(eq(recruitingFootballIdentityRatings.profileId, row.id));
        return mapProfile(row, ratings);
      }, "football.identity.getById");
    },
    async getByOwner(owner) {
      const normalized = normalizeFootballIdentityOwner(owner);
      return withSchemaReadiness(async () => {
        const db = getDb();
        const where = normalized.athleteId
          ? and(
              eq(recruitingFootballIdentityProfiles.athleteId, normalized.athleteId),
              isNull(recruitingFootballIdentityProfiles.supersededAt),
            )
          : and(
              eq(recruitingFootballIdentityProfiles.recruitingSessionId, normalized.sessionId!),
              isNull(recruitingFootballIdentityProfiles.athleteId),
              isNull(recruitingFootballIdentityProfiles.supersededAt),
            );
        const [row] = await db
          .select()
          .from(recruitingFootballIdentityProfiles)
          .where(where)
          .limit(1);
        if (!row) return null;
        const ratings = await db
          .select()
          .from(recruitingFootballIdentityRatings)
          .where(eq(recruitingFootballIdentityRatings.profileId, row.id));
        return mapProfile(row, ratings);
      }, "football.identity.getByOwner");
    },
    async save(input: SaveFootballIdentityInput) {
      const owner = normalizeFootballIdentityOwner(input);
      return withSchemaReadiness(async () => {
        const existing = await this.getByOwner(owner);
        if (existing) assertFootballIdentityOwner(existing, owner);
        const next = applyFootballIdentitySave(existing, { ...input, ...owner });
        const db = getDb();
        const now = new Date(next.updatedAt);
        await db
          .insert(recruitingFootballIdentityProfiles)
          .values({
            id: next.id,
            athleteId: next.athleteId,
            recruitingSessionId: next.sessionId,
            primaryPosition: next.primaryPosition,
            secondaryPositionsJson: next.secondaryPositions,
            includeSpecialTeams: next.includeSpecialTeams,
            taxonomyVersion: next.taxonomyVersion,
            profileVersion: next.profileVersion,
            createdAt: new Date(next.createdAt),
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: recruitingFootballIdentityProfiles.id,
            set: {
              primaryPosition: next.primaryPosition,
              secondaryPositionsJson: next.secondaryPositions,
              includeSpecialTeams: next.includeSpecialTeams,
              taxonomyVersion: next.taxonomyVersion,
              profileVersion: next.profileVersion,
              updatedAt: now,
            },
          });

        for (const rating of next.ratings) {
          await db
            .insert(recruitingFootballIdentityRatings)
            .values({
              profileId: next.id,
              taxonomyKey: rating.taxonomyKey,
              rating: rating.rating,
              evidenceState: rating.evidenceState,
              createdAt: now,
              updatedAt: new Date(rating.updatedAt),
            })
            .onConflictDoUpdate({
              target: [
                recruitingFootballIdentityRatings.profileId,
                recruitingFootballIdentityRatings.taxonomyKey,
              ],
              set: {
                rating: rating.rating,
                evidenceState: rating.evidenceState,
                updatedAt: new Date(rating.updatedAt),
              },
            });
        }

        return (await this.getById(next.id)) ?? next;
      }, "football.identity.save");
    },
  };
}
