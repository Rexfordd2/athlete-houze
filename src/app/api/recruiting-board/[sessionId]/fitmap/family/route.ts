import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
  schemaNotReadyJsonResponse,
} from "@/lib/auth/api-guards";
import { getOwnershipStore } from "@/lib/auth";
import type { AuthorizedBoardSession } from "@/lib/auth/authorize-board-session";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import {
  assertRecruitingBoardAthleteMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { findBoardTargetForFitMap } from "@/lib/fitmap/decisions";
import {
  applyFamilyWorkspacePatch,
  emptyFamilyWorkspace,
  redactFamilyWorkspaceForActor,
  visitChecklistComplete,
  type FamilyActor,
  type FamilyDecisionWorkspace,
} from "@/lib/fitmap/experience/family-decision";
import { getFitMapFamilyStore } from "@/lib/fitmap/experience/get-family-store";
import { recordFitMapSafeEvent } from "@/lib/fitmap/experience/events";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import { normalizeRecruitingSessionId } from "@/lib/recruiting-board/session-id";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

const patchSchema = z.object({
  targetId: z.string().min(1),
  athletePriorities: z.string().optional(),
  parentPriorities: z.string().optional(),
  sharedNotes: z.string().optional(),
  athletePrivateNotes: z.string().optional(),
  guardianPrivateNotes: z.string().optional(),
  visitChecklist: z
    .array(z.object({ id: z.string(), label: z.string(), done: z.boolean() }))
    .optional(),
  questions: z.record(z.string(), z.string()).optional(),
  unresolvedConcerns: z.string().optional(),
  createSummary: z.boolean().optional(),
});

async function resolveActor(access: AuthorizedBoardSession): Promise<FamilyActor> {
  // Claim-owned sessions have no athlete row by design. Never send their
  // web-athlete claim key through the private ownership relationship store.
  if (access.via !== "ownership") return "athlete";
  const store = getOwnershipStore();
  const rel = await store.findActiveRelationship(access.userId, access.athleteId);
  if (rel?.relationshipType === "guardian") return "guardian";
  return "athlete";
}

export async function GET(request: Request, context: RouteContext) {
  const { sessionId: raw } = await context.params;
  const sessionId = normalizeRecruitingSessionId(raw);
  if (!sessionId) {
    return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  }
  let access;
  try {
    access = await requireApiOwnedSession(sessionId, "read", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  try {
    const url = new URL(request.url);
    const targetId = url.searchParams.get("targetId")?.trim() ?? "";
    const actor = await resolveActor(access);
    const store = getFitMapFamilyStore();
    if (targetId) {
      const workspace =
        (await store.get(sessionId, targetId)) ?? emptyFamilyWorkspace(sessionId, targetId);
      return NextResponse.json({
        workspace: redactFamilyWorkspaceForActor(workspace, actor),
        actor,
      });
    }
    const listed = await store.listBySession(sessionId);
    return NextResponse.json({
      workspaces: listed.map((row) => redactFamilyWorkspaceForActor(row, actor)),
      actor,
    });
  } catch (error) {
    if (isSchemaNotReadyError(error)) {
      return schemaNotReadyJsonResponse();
    }
    return NextResponse.json(
      { error: redactErrorForClient(error, "Could not load family workspace.") },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertRecruitingBoardAthleteMutationsAllowed();
  } catch (err) {
    return NextResponse.json({ error: redactErrorForClient(err) }, { status: 403 });
  }

  const { sessionId: raw } = await context.params;
  const sessionId = normalizeRecruitingSessionId(raw);
  if (!sessionId) {
    return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  }

  let access;
  try {
    access = await requireApiOwnedSession(sessionId, "write", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  const parsed = patchSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid family workspace payload." }, { status: 400 });
  }

  try {
    const session = await getRecruitingSessionStore().getSession(sessionId);
    if (!findBoardTargetForFitMap(session, parsed.data.targetId)) {
      return NextResponse.json({ error: "Target is not on this Recruiting Board." }, { status: 404 });
    }
    const actor = await resolveActor(access);
    const store = getFitMapFamilyStore();
    const current =
      (await store.get(sessionId, parsed.data.targetId)) ??
      emptyFamilyWorkspace(sessionId, parsed.data.targetId);
    const wasComplete = visitChecklistComplete(current);
    const hadSummary = Boolean(current.summaryCreatedAt);
    const patch: Partial<FamilyDecisionWorkspace> = {
      ...parsed.data,
      questions: parsed.data.questions as FamilyDecisionWorkspace["questions"] | undefined,
    };
    if (parsed.data.createSummary) {
      patch.summaryCreatedAt = new Date().toISOString();
    }
    const next = applyFamilyWorkspacePatch(current, patch, actor);
    const saved = await store.upsert(next);
    if (visitChecklistComplete(saved) && !wasComplete) {
      recordFitMapSafeEvent("visit_checklist_completed");
    }
    if (saved.summaryCreatedAt && !hadSummary) {
      recordFitMapSafeEvent("family_summary_created");
    }
    if (saved.athletePriorities.trim() || saved.parentPriorities.trim()) {
      recordFitMapSafeEvent("preference_completion");
    }
    return NextResponse.json({
      workspace: redactFamilyWorkspaceForActor(saved, actor),
      actor,
    });
  } catch (error) {
    if (isSchemaNotReadyError(error)) {
      return schemaNotReadyJsonResponse();
    }
    return NextResponse.json(
      { error: redactErrorForClient(error, "Could not save family workspace.") },
      { status: 400 },
    );
  }
}
