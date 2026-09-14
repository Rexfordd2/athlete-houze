import "server-only";

import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { recruitingProgramFootballObservations } from "@/db/schema/program-football-observations";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import { buildProgramObservation } from "./service";
import type { ProgramFootballObservation, UpsertProgramFootballObservationInput } from "./types";
import type { ProgramFootballObservationStore } from "./store.types";
import type { FitMapConfidence, FitMapEvidenceClass } from "@/lib/fitmap/engine/types";

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapRow(
  row: typeof recruitingProgramFootballObservations.$inferSelect,
): ProgramFootballObservation {
  return {
    programKey: row.organizationId ?? row.programProfileId ?? row.taxonomyKey,
    organizationId: row.organizationId,
    programProfileId: row.programProfileId,
    season: row.season,
    phaseCategory: row.phaseCategory,
    taxonomyKey: row.taxonomyKey,
    usageRating: row.usageRating,
    evidenceClass: row.evidenceClass as FitMapEvidenceClass,
    confidence: row.confidence as FitMapConfidence,
    sourceIds: Array.isArray(row.sourceIdsJson) ? row.sourceIdsJson : [],
    sourceTitle: row.sourceTitle,
    sourceUrl: row.sourceUrl,
    lastVerifiedAt: toIso(row.lastVerifiedAt),
    updatedAt: toIso(row.updatedAt) ?? new Date().toISOString(),
  };
}

export function createDrizzleProgramFootballObservationStore(): ProgramFootballObservationStore {
  return {
    async listByProgram(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const where = input.programProfileId
          ? eq(recruitingProgramFootballObservations.programProfileId, input.programProfileId)
          : input.organizationId
            ? eq(recruitingProgramFootballObservations.organizationId, input.organizationId)
            : and(eq(recruitingProgramFootballObservations.organizationId, "__none__"));
        const found = await db.select().from(recruitingProgramFootballObservations).where(where);
        return found.map(mapRow);
      }, "football.observations.list");
    },
    async upsert(input: UpsertProgramFootballObservationInput) {
      return withSchemaReadiness(async () => {
        const next = buildProgramObservation(input);
        const db = getDb();
        const now = new Date(next.updatedAt);
        const [row] = await db
          .insert(recruitingProgramFootballObservations)
          .values({
            programProfileId: next.programProfileId,
            organizationId: next.organizationId,
            season: next.season,
            phaseCategory: String(next.phaseCategory),
            taxonomyKey: next.taxonomyKey,
            usageRating: next.usageRating,
            evidenceClass: next.evidenceClass,
            confidence: next.confidence,
            sourceIdsJson: next.sourceIds,
            sourceTitle: next.sourceTitle,
            sourceUrl: next.sourceUrl,
            lastVerifiedAt: next.lastVerifiedAt ? new Date(next.lastVerifiedAt) : null,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [
              recruitingProgramFootballObservations.organizationId,
              recruitingProgramFootballObservations.season,
              recruitingProgramFootballObservations.taxonomyKey,
            ],
            set: {
              usageRating: next.usageRating,
              evidenceClass: next.evidenceClass,
              confidence: next.confidence,
              sourceIdsJson: next.sourceIds,
              sourceTitle: next.sourceTitle,
              sourceUrl: next.sourceUrl,
              lastVerifiedAt: next.lastVerifiedAt ? new Date(next.lastVerifiedAt) : null,
              updatedAt: now,
            },
          })
          .returning();
        return row ? mapRow(row) : next;
      }, "football.observations.upsert");
    },
  };
}
