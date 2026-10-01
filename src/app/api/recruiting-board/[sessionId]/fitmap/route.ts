import { recruitingTransferApplicationEnabled, saveFitMapDecisionAndTransfer } from "@/lib/recruiting-transfer/application";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
  schemaNotReadyJsonResponse,
} from "@/lib/auth/api-guards";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import {
  assertRecruitingBoardAthleteMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { FITMAP_DECISION_DISCLAIMER } from "@/lib/fitmap/copy";
import {
  FitMapDecisionNotFoundError,
  FitMapDecisionValidationError,
} from "@/lib/fitmap/decisions";
import { getFitMapDecisionStore } from "@/lib/fitmap/get-decision-store";
import { upsertFitMapDecisionForBoard } from "@/lib/fitmap/persist-decision";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import {
  InvalidRecruitingSessionIdError,
  normalizeRecruitingSessionId,
} from "@/lib/recruiting-board/session-id";
import {
  recruitingBoardStoreErrorResponse,
  tryRecruitingBoardStoreErrorResponse,
} from "@/lib/recruiting-board/session-store-http";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

const bodySchema = z.object({
  targetId: z.string().min(1),
  decision: z.string().min(1),
  explanation: z.string().optional(),
}).strict();

function invalidSessionResponse(): NextResponse {
  return NextResponse.json(
    { error: "Invalid session", code: "invalid_session" },
    { status: 400 },
  );
}

function fitmapErrorResponse(error: unknown, fallback: string): NextResponse {
  if (isSchemaNotReadyError(error)) {
    return schemaNotReadyJsonResponse();
  }
  if (error instanceof FitMapDecisionValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof FitMapDecisionNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (
    error instanceof InvalidRecruitingSessionIdError ||
    (error instanceof Error && error.name === "InvalidRecruitingSessionIdError")
  ) {
    return invalidSessionResponse();
  }
  return (
    tryRecruitingBoardStoreErrorResponse(error) ??
    NextResponse.json({ error: redactErrorForClient(error, fallback) }, { status: 400 })
  );
}

export async function GET(request: Request, context: RouteContext) {
  const { sessionId: rawSessionId } = await context.params;
  const sessionId = normalizeRecruitingSessionId(rawSessionId);
  if (!sessionId) {
    return invalidSessionResponse();
  }

  try {
    await requireApiOwnedSession(sessionId, "read", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  try {
    const session = await getRecruitingSessionStore().getSession(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const decisions = await getFitMapDecisionStore().listBySession(sessionId);
    return NextResponse.json({
      sessionId,
      decisions,
      disclaimer: FITMAP_DECISION_DISCLAIMER,
    });
  } catch (error) {
    if (isSchemaNotReadyError(error)) {
      return schemaNotReadyJsonResponse();
    }
    return recruitingBoardStoreErrorResponse(error, "Could not load FitMap decisions.");
  }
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
    return invalidSessionResponse();
  }

  let access;
  try {
    access = await requireApiOwnedSession(sessionId, "write", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid FitMap decision payload." }, { status: 400 });
  }

  try {
    const session = await getRecruitingSessionStore().getSession(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (recruitingTransferApplicationEnabled()) {
      const result = await saveFitMapDecisionAndTransfer({ access, session, targetId: body.targetId, decision: body.decision, explanation: body.explanation });
      return NextResponse.json({ ...result, disclaimer: FITMAP_DECISION_DISCLAIMER });
    }

    const decision = await upsertFitMapDecisionForBoard({
      store: getFitMapDecisionStore(),
      session,
      targetId: body.targetId,
      decision: body.decision,
      explanation: body.explanation,
      decidedByUserId: access.userId,
    });

    return NextResponse.json({
      decision,
      disclaimer: FITMAP_DECISION_DISCLAIMER,
    });
  } catch (error) {
    return fitmapErrorResponse(error, "Could not save FitMap decision.");
  }
}
