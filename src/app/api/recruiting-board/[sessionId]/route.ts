import { NextResponse } from "next/server";
import {
  gateBoardSummaryForClient,
  loadOwnedBoardSummary,
  type OwnedBoardSurface,
} from "@/lib/recruiting-board/load-owned-board-summary";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import { syncExternalEngineSessionIfNeeded } from "@/lib/recruiting-board/sync-external-engine-session";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";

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

export async function GET(request: Request, context: RouteContext) {
  try {
    const { sessionId } = await context.params;
    await requireApiOwnedSession(sessionId, "read");

    const url = new URL(request.url);
    const surface = parseSurface(url.searchParams.get("surface"));

    // Terminal sessions never contact the external engine on board paint.
    // Building sessions may sync once before the lightweight summary read.
    let summary = await loadOwnedBoardSummary(sessionId, { surface });
    if (summary && isBuildingStatus(summary.status)) {
      await syncExternalEngineSessionIfNeeded(sessionId);
      summary = await loadOwnedBoardSummary(sessionId, { surface });
    }

    if (!summary) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json(gateBoardSummaryForClient(summary));
  } catch (error) {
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
