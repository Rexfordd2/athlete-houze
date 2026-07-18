import { NextResponse } from "next/server";
import { getOwnedBoardFirstPaintColdSafe } from "@/lib/recruiting-board/owned-board-first-paint-cold";
import {
  InvalidRecruitingSessionIdError,
  normalizeRecruitingSessionId,
} from "@/lib/recruiting-board/session-id";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import { ownershipErrorResponse } from "@/lib/auth/api-guards";
import type { ClientRecruitingPackage } from "@/lib/recruiting-board/types";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

function invalidSessionResponse(): NextResponse {
  return NextResponse.json(
    { error: "Invalid session", code: "invalid_session" },
    { status: 400 },
  );
}

/** Plain JSON only — never leak class instances into the Workers response. */
function jsonClientResponse(client: ClientRecruitingPackage): NextResponse {
  const plain = JSON.parse(JSON.stringify(client)) as ClientRecruitingPackage;
  return NextResponse.json(plain);
}

/**
 * Owned-board first-paint GET — cold-isolate safe.
 * Read-only: no engine sync, no ranking, no package parse, no writes.
 */
export async function GET(_request: Request, context: RouteContext) {
  try {
    const { sessionId: rawSessionId } = await context.params;
    const sessionId = normalizeRecruitingSessionId(rawSessionId);
    if (!sessionId) {
      return invalidSessionResponse();
    }

    const firstPaint = await getOwnedBoardFirstPaintColdSafe(sessionId);
    if (!firstPaint) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return jsonClientResponse(firstPaint.client);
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
    return recruitingBoardStoreErrorResponse(error, "Could not load your board.");
  }
}
