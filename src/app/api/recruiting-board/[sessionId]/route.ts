import { NextResponse } from "next/server";
import {
  gateBoardSummaryForClient,
  loadOwnedBoardSummary,
  type OwnedBoardSurface,
} from "@/lib/recruiting-board/load-owned-board-summary";
import { getOwnedRecruitingBoardFirstPaint } from "@/lib/recruiting-board/owned-board-first-paint";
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

function parseSurface(value: string | null): OwnedBoardSurface {
  if (value === "drafts" || value === "plan") return value;
  return "board";
}

function isBuildingStatus(status: string | undefined): boolean {
  return status === "pending" || status === "running";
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

export async function GET(request: Request, context: RouteContext) {
  try {
    const { sessionId: rawSessionId } = await context.params;
    const sessionId = normalizeRecruitingSessionId(rawSessionId);
    if (!sessionId) {
      return invalidSessionResponse();
    }

    const url = new URL(request.url);
    const surface = parseSurface(url.searchParams.get("surface"));

    // Single-pass authorization + bounded board projection for cold renders.
    const firstPaint = await getOwnedRecruitingBoardFirstPaint(sessionId, {
      surface,
    });
    if (!firstPaint) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Terminal sessions never contact the external engine on board paint.
    // Building sessions may sync once; sync failures must not turn an otherwise
    // authorized first-paint into HTTP 5xx — return the already-loaded summary.
    if (isBuildingStatus(firstPaint.summary.status)) {
      try {
        const { syncExternalEngineSessionIfNeeded } = await import(
          "@/lib/recruiting-board/sync-external-engine-session"
        );
        await syncExternalEngineSessionIfNeeded(sessionId);
        const refreshed = await loadOwnedBoardSummary(sessionId, { surface });
        if (refreshed) {
          return jsonClientResponse(gateBoardSummaryForClient(refreshed));
        }
      } catch {
        // Keep first-paint client projection; optional engine sync is best-effort.
      }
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
