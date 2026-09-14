import "server-only";

import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  recruitingMomentumEvents,
  recruitingPositionOpportunityEvidence,
} from "@/db/schema/opportunity-momentum";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import type { PositionOpportunityEvidence, PositionOpportunityEvidenceKind } from "./derive";
import type { RecruitingMomentumEvent, RecruitingMomentumEventType } from "../momentum/derive";
import type { OpportunityMomentumStore } from "./store.types";

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function createDrizzleOpportunityMomentumStore(): OpportunityMomentumStore {
  return {
    async listOpportunity(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const where = input.athleteId
          ? and(
              eq(recruitingPositionOpportunityEvidence.athleteId, input.athleteId),
              eq(recruitingPositionOpportunityEvidence.organizationId, input.organizationId),
            )
          : and(
              eq(recruitingPositionOpportunityEvidence.recruitingSessionId, input.sessionId ?? ""),
              eq(recruitingPositionOpportunityEvidence.organizationId, input.organizationId),
            );
        const rows = await db.select().from(recruitingPositionOpportunityEvidence).where(where);
        return rows.map((row) => ({
          athleteId: row.athleteId,
          sessionId: row.recruitingSessionId,
          organizationId: row.organizationId,
          organizationName: row.organizationName,
          evidenceKind: row.evidenceKind as PositionOpportunityEvidenceKind,
          detail: row.detail,
          sourceTitle: row.sourceTitle,
          sourceUrl: row.sourceUrl,
          verified: row.verified,
          lastVerifiedAt: toIso(row.lastVerifiedAt),
        }));
      }, "football.opportunity.list");
    },
    async addOpportunity(row) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        await db.insert(recruitingPositionOpportunityEvidence).values({
          athleteId: row.athleteId,
          recruitingSessionId: row.sessionId,
          organizationId: row.organizationId,
          organizationName: row.organizationName,
          evidenceKind: row.evidenceKind,
          detail: row.detail,
          sourceTitle: row.sourceTitle,
          sourceUrl: row.sourceUrl,
          verified: row.verified,
          lastVerifiedAt: row.lastVerifiedAt ? new Date(row.lastVerifiedAt) : null,
        });
        return row;
      }, "football.opportunity.add");
    },
    async listMomentum(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const where = input.athleteId
          ? and(
              eq(recruitingMomentumEvents.athleteId, input.athleteId),
              eq(recruitingMomentumEvents.organizationId, input.organizationId),
            )
          : and(
              eq(recruitingMomentumEvents.recruitingSessionId, input.sessionId ?? ""),
              eq(recruitingMomentumEvents.organizationId, input.organizationId),
            );
        const rows = await db.select().from(recruitingMomentumEvents).where(where);
        return rows.map((row) => ({
          athleteId: row.athleteId,
          sessionId: row.recruitingSessionId,
          organizationId: row.organizationId,
          organizationName: row.organizationName,
          eventType: row.eventType as RecruitingMomentumEventType,
          occurredAt: toIso(row.occurredAt) ?? new Date().toISOString(),
          detail: row.detail,
          sourceTitle: row.sourceTitle,
          sourceUrl: row.sourceUrl,
          verified: row.verified,
        }));
      }, "football.momentum.list");
    },
    async addMomentumEvent(row) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        await db.insert(recruitingMomentumEvents).values({
          athleteId: row.athleteId,
          recruitingSessionId: row.sessionId,
          organizationId: row.organizationId,
          organizationName: row.organizationName,
          eventType: row.eventType,
          occurredAt: new Date(row.occurredAt),
          detail: row.detail,
          sourceTitle: row.sourceTitle,
          sourceUrl: row.sourceUrl,
          verified: row.verified,
        });
        return row;
      }, "football.momentum.add");
    },
  };
}
