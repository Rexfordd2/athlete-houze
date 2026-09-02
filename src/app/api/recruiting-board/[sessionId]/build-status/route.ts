import { NextResponse } from "next/server";
import { withDbTimeout } from "@/db/client";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
import {
  InvalidRecruitingSessionIdError,
  normalizeRecruitingSessionId,
} from "@/lib/recruiting-board/session-id";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import { gatePackageForClient } from "@/lib/recruiting-board/safety-gates";
import { syncExternalEngineSessionIfNeeded } from "@/lib/recruiting-board/sync-external-engine-session";
import { loadSession } from "@/lib/recruiting-board/session-store";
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
 * POST — one authorized build-progress sync for an owned session.
 * Engine completion writes belong here (and on retry), never on board GET.
 */
export async function POST(request: Request, context: RouteContext) {
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;
  const limited = checkRateLimit(
    clientKeyFromRequest({ ip, route: "recruiting-build-status" }),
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

  try {
    const { sessionId: rawSessionId } = await context.params;
    const sessionId = normalizeRecruitingSessionId(rawSessionId);
    if (!sessionId) {
      return invalidSessionResponse();
    }

    await requireApiOwnedSession(sessionId, "write", request);

    const synced = await withDbTimeout(
      syncExternalEngineSessionIfNeeded(sessionId),
      12_000,
      "sync recruiting board build status",
    );
    const latest =
      synced ??
      (await withDbTimeout(
        loadSession(sessionId),
        6_000,
        "load recruiting board session",
      ));

    if (!latest) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json(
      gatePackageForClient(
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
    return recruitingBoardStoreErrorResponse(
      error,
      "Could not check your board build.",
    );
  }
}
