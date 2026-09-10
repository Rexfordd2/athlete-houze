import { NextResponse } from "next/server";
import { getOwnedBoardFirstPaintColdSafe } from "@/lib/recruiting-board/owned-board-first-paint-cold";
import {
  gateBoardSummaryForClient,
  loadOwnedBoardSummary,
  type OwnedBoardSurface,
} from "@/lib/recruiting-board/load-owned-board-summary";
import {
  InvalidRecruitingSessionIdError,
  normalizeRecruitingSessionId,
} from "@/lib/recruiting-board/session-id";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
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

function parseSurface(raw: string | null): OwnedBoardSurface {
  if (raw === "drafts" || raw === "plan") return raw;
  return "board";
}

/**
 * Owned-board first-paint GET.
 * - board (default): cold-isolate safe (auth inside cold loader; no draft bodies)
 * - drafts / plan: require owned session, then surface-gated summary hydration
 */
export async function GET(request: Request, context: RouteContext) {
  try {
    const { sessionId: rawSessionId } = await context.params;
    const sessionId = normalizeRecruitingSessionId(rawSessionId);
    if (!sessionId) {
      return invalidSessionResponse();
    }

    const surface = parseSurface(new URL(request.url).searchParams.get("surface"));

    if (surface === "board") {
      const firstPaint = await getOwnedBoardFirstPaintColdSafe(sessionId, request);
      if (!firstPaint) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      return jsonClientResponse(firstPaint.client);
    }

    await requireApiOwnedSession(sessionId, "read", request);
    const summary = await loadOwnedBoardSummary(sessionId, { surface });
    if (!summary) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return jsonClientResponse(gateBoardSummaryForClient(summary));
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
        error.name === "AuthRuntimeError" ||
        error.name === "InternalUserProvisioningError" ||
        error.name === "AccountDisabledError")
    ) {
      return ownershipErrorResponse(error);
    }
    return recruitingBoardStoreErrorResponse(error, "Could not load your board.");
  }
}
