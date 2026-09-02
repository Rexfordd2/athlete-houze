import { NextResponse } from "next/server";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
import {
  assertRecruitingBoardBuildsAllowed,
  RecruitingBoardBuildConfigError,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import {
  InvalidRecruitingSessionIdError,
  normalizeRecruitingSessionId,
} from "@/lib/recruiting-board/session-id";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import { gatePackageForClient } from "@/lib/recruiting-board/safety-gates";
import {
  RecruitingBoardRetryError,
  retryOwnedRecruitingBoardBuild,
} from "@/lib/recruiting-board/retry-owned-recruiting-board-build";
import {
  checkRateLimit,
  clientKeyFromRequest,
} from "@/lib/security/rate-limit";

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
 * POST — restart a failed owned recruiting board build on the same session.
 * Does not create a new session. Board GET remains read-only.
 */
export async function POST(request: Request, context: RouteContext) {
  try {
    assertRecruitingBoardBuildsAllowed();
  } catch (err) {
    const status = err instanceof RecruitingBoardBuildConfigError ? 503 : 403;
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status },
    );
  }

  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;
  const limited = checkRateLimit(
    clientKeyFromRequest({ ip, route: "recruiting-retry" }),
    { limit: 10, windowMs: 60_000 },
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

  try {
    const { sessionId: rawSessionId } = await context.params;
    const sessionId = normalizeRecruitingSessionId(rawSessionId);
    if (!sessionId) {
      return invalidSessionResponse();
    }

    await requireApiOwnedSession(sessionId, "write", request);

    // Do not wrap external createJob in the short DB timeout — that can leave a
    // session "running" with no externalJobId when the race loses. Ownership and
    // session I/O still use bounded helpers inside the retry path / store.
    const result = await retryOwnedRecruitingBoardBuild(sessionId);

    const latest = result.session;
    return NextResponse.json(
      {
        ...gatePackageForClient(
          latest.id,
          latest.status,
          latest.stage,
          latest.package,
          latest.verifications,
          latest.enginePublicError ?? latest.error,
          latest.weeklyTracker,
          latest.targetStatuses,
          latest.isDevDemo,
          undefined,
          {
            internalErrorCode: latest.engineInternalErrorCode,
            occurredAt: latest.updatedAt,
            athleteId: latest.intake.athleteId,
          },
        ),
        retryStarted: result.started,
      },
      { status: 202 },
    );
  } catch (error) {
    if (
      error instanceof InvalidRecruitingSessionIdError ||
      (error instanceof Error && error.name === "InvalidRecruitingSessionIdError")
    ) {
      return invalidSessionResponse();
    }
    if (
      error instanceof Error &&
      (error.name === "OwnershipAuthorizationError" ||
        error.name === "AuthenticationRequiredError" ||
        error.name === "AccountDisabledError")
    ) {
      return ownershipErrorResponse(error);
    }
    if (
      error instanceof RecruitingBoardRetryError ||
      (error instanceof Error && error.name === "RecruitingBoardRetryError")
    ) {
      const code =
        error instanceof RecruitingBoardRetryError
          ? error.code
          : "not_retryable";
      const status =
        code === "already_complete"
          ? 409
          : code === "not_found"
            ? 404
            : 400;
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Retry denied.", code },
        { status },
      );
    }
    return recruitingBoardStoreErrorResponse(
      error,
      "Could not retry your board build.",
    );
  }
}
