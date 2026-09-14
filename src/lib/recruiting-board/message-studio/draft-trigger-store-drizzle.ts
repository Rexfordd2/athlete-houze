import "server-only";

import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { recruitingMessageDraftTriggers } from "@/db/schema/recruiting-message-studio";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import type { DraftTriggerStatus, DraftTriggerSuggestion, DraftTriggerType } from "./draft-triggers";
import type { DraftTriggerStore } from "./draft-trigger-store";

function mapRow(
  row: typeof recruitingMessageDraftTriggers.$inferSelect,
): DraftTriggerSuggestion {
  return {
    id: row.id,
    athleteId: row.athleteId,
    sessionId: row.recruitingSessionId,
    organizationId: row.organizationId,
    organizationName: row.organizationName,
    triggerType: row.triggerType as DraftTriggerType,
    triggerFamily: row.triggerFamily as DraftTriggerSuggestion["triggerFamily"],
    triggerDate: row.triggerDate.toISOString(),
    fingerprint: row.fingerprint,
    whyThisDraftExists: row.whyThisDraftExists,
    supportingClaims: Array.isArray(row.supportingClaimsJson) ? row.supportingClaimsJson : [],
    draftText: row.draftText,
    claimsLedger: row.claimsLedgerJson ?? {},
    status: row.status as DraftTriggerStatus,
    researchOnly: row.researchOnly,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function createDrizzleDraftTriggerStore(): DraftTriggerStore {
  return {
    async list(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const found = await db
          .select()
          .from(recruitingMessageDraftTriggers)
          .where(
            and(
              eq(recruitingMessageDraftTriggers.athleteId, input.athleteId),
              eq(recruitingMessageDraftTriggers.recruitingSessionId, input.sessionId),
            ),
          );
        return found.map(mapRow);
      }, "message.draftTriggers.list");
    },
    async insert(row) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [created] = await db
          .insert(recruitingMessageDraftTriggers)
          .values({
            id: row.id,
            athleteId: row.athleteId,
            recruitingSessionId: row.sessionId,
            organizationId: row.organizationId,
            organizationName: row.organizationName,
            triggerType: row.triggerType,
            triggerFamily: row.triggerFamily,
            triggerDate: new Date(row.triggerDate),
            fingerprint: row.fingerprint,
            whyThisDraftExists: row.whyThisDraftExists,
            supportingClaimsJson: row.supportingClaims,
            draftText: row.draftText,
            claimsLedgerJson: row.claimsLedger,
            status: row.status,
            researchOnly: row.researchOnly,
            createdAt: new Date(row.createdAt),
            updatedAt: new Date(row.updatedAt),
          })
          .returning();
        return created ? mapRow(created) : row;
      }, "message.draftTriggers.insert");
    },
    async updateStatus(input) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const now = new Date();
        const [updated] = await db
          .update(recruitingMessageDraftTriggers)
          .set({
            status: input.status,
            draftText: input.draftText,
            updatedAt: now,
            dismissedAt: input.status === "dismissed" ? now : undefined,
            copiedAt: input.status === "copied" ? now : undefined,
            supersededAt: input.status === "superseded" ? now : undefined,
          })
          .where(
            and(
              eq(recruitingMessageDraftTriggers.id, input.id),
              eq(recruitingMessageDraftTriggers.athleteId, input.athleteId),
            ),
          )
          .returning();
        return updated ? mapRow(updated) : null;
      }, "message.draftTriggers.update");
    },
  };
}
