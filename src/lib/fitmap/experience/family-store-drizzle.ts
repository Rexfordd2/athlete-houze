import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { recruitingFitmapFamilyWorkspaces } from "@/db/schema/fitmap";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import { emptyFamilyWorkspace, type FamilyDecisionWorkspace } from "./family-decision";
import type { FitMapFamilyStore } from "./family-store.types";

function asWorkspace(
  sessionId: string,
  targetId: string,
  json: Record<string, unknown> | null | undefined,
): FamilyDecisionWorkspace {
  const base = emptyFamilyWorkspace(sessionId, targetId);
  if (!json || typeof json !== "object") return base;
  return {
    ...base,
    ...json,
    sessionId,
    targetId,
    visitChecklist: Array.isArray(json.visitChecklist)
      ? (json.visitChecklist as FamilyDecisionWorkspace["visitChecklist"])
      : base.visitChecklist,
    questions: {
      ...base.questions,
      ...(typeof json.questions === "object" && json.questions
        ? (json.questions as FamilyDecisionWorkspace["questions"])
        : {}),
    },
    journal: Array.isArray(json.journal)
      ? (json.journal as FamilyDecisionWorkspace["journal"])
      : [],
  };
}

export function createDrizzleFitMapFamilyStore(): FitMapFamilyStore {
  return {
    async get(sessionId, targetId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const [row] = await db
          .select()
          .from(recruitingFitmapFamilyWorkspaces)
          .where(
            and(
              eq(recruitingFitmapFamilyWorkspaces.recruitingSessionId, sessionId),
              eq(recruitingFitmapFamilyWorkspaces.targetId, targetId),
            ),
          )
          .limit(1);
        return row ? asWorkspace(sessionId, targetId, row.workspaceJson) : null;
      }, "fitmap.family.get");
    },

    async listBySession(sessionId) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const rows = await db
          .select()
          .from(recruitingFitmapFamilyWorkspaces)
          .where(eq(recruitingFitmapFamilyWorkspaces.recruitingSessionId, sessionId))
          .orderBy(desc(recruitingFitmapFamilyWorkspaces.updatedAt));
        return rows.map((row) => asWorkspace(sessionId, row.targetId, row.workspaceJson));
      }, "fitmap.family.list");
    },

    async upsert(workspace) {
      return withSchemaReadiness(async () => {
        const db = getDb();
        const now = new Date();
        const [row] = await db
          .insert(recruitingFitmapFamilyWorkspaces)
          .values({
            recruitingSessionId: workspace.sessionId,
            targetId: workspace.targetId,
            workspaceJson: workspace as unknown as Record<string, unknown>,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [
              recruitingFitmapFamilyWorkspaces.recruitingSessionId,
              recruitingFitmapFamilyWorkspaces.targetId,
            ],
            set: {
              workspaceJson: workspace as unknown as Record<string, unknown>,
              updatedAt: now,
            },
          })
          .returning();
        return asWorkspace(workspace.sessionId, workspace.targetId, row.workspaceJson);
      }, "fitmap.family.upsert");
    },
  };
}
