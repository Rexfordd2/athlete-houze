import { NextResponse } from "next/server";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
import { FITMAP_EVAL_DISCLAIMER } from "@/lib/fitmap/copy";
import { evaluateFitMapForBoard } from "@/lib/fitmap/engine/evaluate-for-board";
import { getFitMapSnapshotStore } from "@/lib/fitmap/get-snapshot-store";
import { persistFitMapSnapshots } from "@/lib/fitmap/persist-snapshots";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import {
  InvalidRecruitingSessionIdError,
  normalizeRecruitingSessionId,
} from "@/lib/recruiting-board/session-id";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

function invalidSessionResponse(): NextResponse {
  return NextResponse.json(
    { error: "Invalid session", code: "invalid_session" },
    { status: 400 },
  );
}

/**
 * Derived factor evaluations for the current board shortlist.
 * Computes fresh readings, then appends immutable 0022 snapshots when the
 * schema is ready. Missing 0022 never blocks the derived response.
 */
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

    const evaluations = evaluateFitMapForBoard({
      sessionId,
      targets: session.package?.best25Targets ?? [],
      intake: session.intake,
      verifications: session.verifications,
      targetStatuses: session.targetStatuses,
    });

    const persisted = await persistFitMapSnapshots({
      store: getFitMapSnapshotStore(),
      sessionId,
      athleteId: session.intake?.athleteId,
      evaluations,
    });

    return NextResponse.json({
      sessionId,
      evaluations,
      persistedCount: persisted.saved.length,
      persistStatus: persisted.skippedReason,
      disclaimer: FITMAP_EVAL_DISCLAIMER,
    });
  } catch (error) {
    if (
      error instanceof InvalidRecruitingSessionIdError ||
      (error instanceof Error && error.name === "InvalidRecruitingSessionIdError")
    ) {
      return invalidSessionResponse();
    }
    return recruitingBoardStoreErrorResponse(error, "Could not evaluate FitMap factors.");
  }
}
