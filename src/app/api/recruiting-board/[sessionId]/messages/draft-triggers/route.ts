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
import {
  containsBannedDraftPhrase,
  DRAFT_TRIGGER_STATUSES,
  type DraftTriggerStatus,
} from "@/lib/recruiting-board/message-studio/draft-triggers";
import { getDraftTriggerStore } from "@/lib/recruiting-board/message-studio/get-draft-trigger-store";
import { suggestDraftTrigger } from "@/lib/recruiting-board/message-studio/draft-trigger-store";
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

const QA_SAFE_ATHLETE_TRIGGERS = ["new_academic_update", "new_profile_proof"] as const;

const createSchema = z.object({
  triggerType: z.enum(QA_SAFE_ATHLETE_TRIGGERS),
  organizationId: z.string().min(1),
  verifiedClaims: z.array(z.string().min(1).max(240)).min(1).max(4),
});

const BLOCKED_QA_CLAIM = /offer|roster need|film request|visit invite|coach interest|they are interested/i;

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

export async function POST(request: Request, context: RouteContext) {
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

  let parsed: z.infer<typeof createSchema>;
  try {
    parsed = createSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid trigger payload" }, { status: 400 });
  }

  const claims = parsed.verifiedClaims.map((claim) => claim.trim()).filter(Boolean);
  if (
    claims.some(
      (claim) => containsBannedDraftPhrase(claim) || BLOCKED_QA_CLAIM.test(claim),
    )
  ) {
    return NextResponse.json({ error: "Claim is not allowed" }, { status: 400 });
  }

  const session = await getRecruitingSessionStore().getSession(sessionId);
  if (!session?.package) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const target = session.package.best25Targets.find(
    (row) => row.organizationId === parsed.organizationId,
  );
  if (!target) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const suggestion = await suggestDraftTrigger(getDraftTriggerStore(), {
    athleteId: access.athleteId,
    sessionId,
    organizationId: target.organizationId,
    organizationName: target.organizationName,
    triggerType: parsed.triggerType,
    triggerDate: new Date().toISOString(),
    verifiedClaims: claims,
  });
  if (!suggestion) {
    return NextResponse.json(
      { suggestion: null, send: false, copyOnly: true, deduped: true },
      { status: 200 },
    );
  }
  return NextResponse.json({ suggestion, send: false, copyOnly: true });
}
