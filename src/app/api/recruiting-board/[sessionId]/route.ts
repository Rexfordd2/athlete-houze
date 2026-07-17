import { NextResponse } from "next/server";
import {
  gateBoardSummaryForClient,
  loadOwnedBoardSummary,
  type OwnedBoardSurface,
} from "@/lib/recruiting-board/load-owned-board-summary";
import { getOwnedRecruitingBoardFirstPaint } from "@/lib/recruiting-board/owned-board-first-paint";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import { ownershipErrorResponse } from "@/lib/auth/api-guards";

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
    // Building sessions may sync once before a second lightweight summary
    // read; the sync module graph loads lazily so terminal cold paints never
    // evaluate the external-engine/contract dependencies.
    if (isBuildingStatus(firstPaint.summary.status)) {
      const { syncExternalEngineSessionIfNeeded } = await import(
        "@/lib/recruiting-board/sync-external-engine-session"
      );
      await syncExternalEngineSessionIfNeeded(sessionId);
      const refreshed = await loadOwnedBoardSummary(sessionId, { surface });
      if (refreshed) {
        return NextResponse.json(gateBoardSummaryForClient(refreshed));
      }
    }

    return NextResponse.json(firstPaint.client);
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
