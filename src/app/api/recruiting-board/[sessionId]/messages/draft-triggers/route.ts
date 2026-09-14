import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
import {
  assertRecruitingBoardAthleteMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { DRAFT_TRIGGER_STATUSES, type DraftTriggerStatus } from "@/lib/recruiting-board/message-studio/draft-triggers";
import { getDraftTriggerStore } from "@/lib/recruiting-board/message-studio/get-draft-trigger-store";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import { normalizeRecruitingSessionId } from "@/lib/recruiting-board/session-id";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

const patchSchema = z.object({
  id: z.string().min(1),
  status: z.string().min(1),
  draftText: z.string().max(6000).optional(),
});

export async function GET(request: Request, context: RouteContext) {
  const { sessionId: rawSessionId } = await context.params;
  const sessionId = normalizeRecruitingSessionId(rawSessionId);
  if (!sessionId) {
    return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  }
  let access;
  try {
    access = await requireApiOwnedSession(sessionId, "read", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }
  const session = await getRecruitingSessionStore().getSession(sessionId);
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const suggestions = await getDraftTriggerStore().list({
    athleteId: access.athleteId,
    sessionId,
  });
  return NextResponse.json({
    suggestions,
    send: false,
    copyOnly: true,
  });
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertRecruitingBoardAthleteMutationsAllowed();
  } catch (err) {
    return NextResponse.json({ error: redactErrorForClient(err) }, { status: 403 });
  }
  const { sessionId: rawSessionId } = await context.params;
  const sessionId = normalizeRecruitingSessionId(rawSessionId);
  if (!sessionId) {
    return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  }
  let access;
  try {
    access = await requireApiOwnedSession(sessionId, "write", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }
  const parsed = patchSchema.parse(await request.json());
  if (!(DRAFT_TRIGGER_STATUSES as readonly string[]).includes(parsed.status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }
  const status = parsed.status as DraftTriggerStatus;
  if (status === "suggested") {
    return NextResponse.json({ error: "Invalid status transition" }, { status: 400 });
  }
  const updated = await getDraftTriggerStore().updateStatus({
    id: parsed.id,
    athleteId: access.athleteId,
    status,
    draftText: parsed.draftText,
  });
  if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ suggestion: updated, send: false });
}
