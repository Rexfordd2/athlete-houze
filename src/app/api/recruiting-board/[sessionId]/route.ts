import { NextResponse } from "next/server";
import { loadSession } from "@/lib/recruiting-board/session-store";
import { isDevDemoRecruitingSession } from "@/lib/recruiting-board/dev-seed-session";
import { gatePackageForClient } from "@/lib/recruiting-board/safety-gates";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import { syncExternalEngineSessionIfNeeded } from "@/lib/recruiting-board/sync-external-engine-session";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { sessionId } = await context.params;
    const session =
      (await syncExternalEngineSessionIfNeeded(sessionId)) ??
      (await loadSession(sessionId));

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    return NextResponse.json(
      gatePackageForClient(
        session.id,
        session.status,
        session.stage,
        session.package,
        session.verifications,
        session.enginePublicError ?? session.error,
        session.weeklyTracker,
        session.targetStatuses,
        isDevDemoRecruitingSession(session),
      ),
    );
  } catch (error) {
    return recruitingBoardStoreErrorResponse(error, "Could not load your board.");
  }
}
