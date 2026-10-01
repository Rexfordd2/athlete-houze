import { NextResponse } from "next/server";
import { buildFootballGamePlan } from "@/lib/football-lead-magnet/build-game-plan";
import { resolvePublicGamePlanSession } from "@/lib/football-lead-magnet/resolve-public-game-plan-session";
import { isDevDemoRecruitingSession } from "@/lib/recruiting-board/dev-demo-guard";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import { resolveSignedInUserId } from "@/lib/auth";
import {
  checkRateLimit,
  clientKeyFromRequest,
} from "@/lib/security/rate-limit";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

/**
 * Public lead-magnet projection of a recruiting board session.
 * Returns a limited, anonymous-safe game plan — never drafts, never contact URLs,
 * never bulk contact lake data, never fictional schools.
 *
 * Intentionally lightweight: does not run full Best 25 construction, Journey,
 * outreach drafts, or local engine filesystem access. External engine sync runs
 * at most once and only while the session is still building.
 */
export async function GET(request: Request, context: RouteContext) {
  try {
    const { sessionId } = await context.params;
    if (!sessionId?.trim()) {
      return NextResponse.json({ error: "Session id is required." }, { status: 400 });
    }

    const ip =
      request.headers.get("cf-connecting-ip") ??
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      null;
    const limited = checkRateLimit(
      clientKeyFromRequest({ ip, route: "football-game-plan" }),
      { limit: 60, windowMs: 60_000 },
    );
    if (!limited.ok) {
      return NextResponse.json(
        { error: "Too many requests" },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(limited.retryAfterMs / 1000)),
          },
        },
      );
    }

    const session = await resolvePublicGamePlanSession(sessionId);

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    // Public board ownership is independent of the private legal/profile gate.
    const signedInUserId = await resolveSignedInUserId();
    const accountLinked = Boolean(
      signedInUserId && session.authenticatedOwnerUserId === signedInUserId,
    );
    // Private athlete-profile saving remains fail-closed until legal setup is ready.
    const privateSavingEnabled = isPrivateOnboardingLegalAllowed();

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
          privateSavingEnabled,
          accountLinked,
        }),
      );
    }

    const pkg = session.package;
    const plan = buildFootballGamePlan({
      sessionId: session.id,
      status: session.status,
      stage: session.stage,
      // Public projection only needs a bounded preview — never hydrate/outreach
      // drafts or additional-75 boards for the initial conversion response.
      targets: (pkg?.best25Targets ?? []).slice(0, 25),
      verifications: session.verifications,
      missingProof: pkg?.missingProof ?? [],
      pathwaySummary: pkg?.pathwaySummary,
      intake: session.intake,
      publicError: session.enginePublicError ?? session.error,
      privateSavingEnabled,
      accountLinked,
    });

    return NextResponse.json(plan);
  } catch (error) {
    return recruitingBoardStoreErrorResponse(
      error,
      "Could not load your football recruiting game plan.",
    );
  }
}
