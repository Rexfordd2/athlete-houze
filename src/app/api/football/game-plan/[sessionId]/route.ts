import { NextResponse } from "next/server";
import { buildFootballGamePlan } from "@/lib/football-lead-magnet/build-game-plan";
import { isDevDemoRecruitingSession } from "@/lib/recruiting-board/dev-seed-session";
import { loadSession } from "@/lib/recruiting-board/session-store";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import { syncExternalEngineSessionIfNeeded } from "@/lib/recruiting-board/sync-external-engine-session";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

/**
 * Public lead-magnet projection of a recruiting board session.
 * Returns a limited, anonymous-safe game plan — never drafts, never contact URLs,
 * never bulk contact lake data, never fictional schools.
 */
export async function GET(_request: Request, context: RouteContext) {
  try {
    const { sessionId } = await context.params;
    if (!sessionId?.trim()) {
      return NextResponse.json({ error: "Session id is required." }, { status: 400 });
    }

    const session =
      (await syncExternalEngineSessionIfNeeded(sessionId)) ??
      (await loadSession(sessionId));

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    // Dev-demo / fictional seed boards must never power the public lead magnet.
    if (isDevDemoRecruitingSession(session)) {
      return NextResponse.json(
        buildFootballGamePlan({
          sessionId: session.id,
          status: "failed",
          stage: session.stage,
          targets: [],
          verifications: [],
          missingProof: [],
          pathwaySummary: null,
          intake: session.intake,
          publicError:
            "Demo seed boards are not shown on the public football page. Build a real plan instead.",
        }),
      );
    }

    const pkg = session.package;
    const plan = buildFootballGamePlan({
      sessionId: session.id,
      status: session.status,
      stage: session.stage,
      targets: pkg?.best25Targets ?? [],
      verifications: session.verifications,
      missingProof: pkg?.missingProof ?? [],
      pathwaySummary: pkg?.pathwaySummary,
      intake: session.intake,
      publicError: session.enginePublicError ?? session.error,
    });

    return NextResponse.json(plan);
  } catch (error) {
    return recruitingBoardStoreErrorResponse(
      error,
      "Could not load your football recruiting game plan.",
    );
  }
}
