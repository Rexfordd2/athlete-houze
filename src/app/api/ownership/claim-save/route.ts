import { NextResponse } from "next/server";
import { claimAndSaveFootballBoard } from "@/lib/auth/claim-and-save-board";
import {
  checkRateLimit,
  clientKeyFromRequest,
} from "@/lib/security/rate-limit";
import { PRIVATE_NO_STORE_HEADERS } from "@/lib/http/private-no-store";

export const runtime = "nodejs";

/**
 * Authenticated Save Board claim — ownership only.
 *
 * Lives under `/api/ownership/claim-save` (outside `/api/recruiting-board/[sessionId]`
 * and outside `/api/football/*`) so Clerk middleware establishes session context
 * without dynamic-route collisions or anonymous CPU bypass.
 *
 * Does not call the external recruiting service, load contact datasets, rank
 * targets, or build boards.
 */
export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("cf-connecting-ip") ??
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      null;
    const limited = checkRateLimit(
      clientKeyFromRequest({ ip, route: "ownership-claim-save" }),
      { limit: 20, windowMs: 60_000 },
    );
    if (!limited.ok) {
      return NextResponse.json(
        { success: false as const, error: "Too many requests." },
        { status: 429, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false as const, error: "Invalid save payload." },
        { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    const result = await claimAndSaveFootballBoard(body);

    if (result.success) {
      return NextResponse.json(result, {
        status: 200,
        headers: PRIVATE_NO_STORE_HEADERS,
      });
    }

    if (result.requiresAuth) {
      return NextResponse.json(result, {
        status: 401,
        headers: PRIVATE_NO_STORE_HEADERS,
      });
    }

    if ("accessDenied" in result && result.accessDenied) {
      return NextResponse.json(result, {
        status: 403,
        headers: PRIVATE_NO_STORE_HEADERS,
      });
    }

    // Soft application failures stay JSON 200/400 — never platform 503 mapping.
    const clientError =
      /invalid|acknowledge|confirm|expired|already|linked|not found|unavailable|too many|sign in|under-13|age attestation|parent\/guardian|versions changed|legal configuration|placeholder/i.test(
        result.error,
      );
    return NextResponse.json(result, {
      status: clientError ? 400 : 200,
      headers: PRIVATE_NO_STORE_HEADERS,
    });
  } catch {
    return NextResponse.json(
      {
        success: false as const,
        error: "Save is temporarily unavailable. Try again in a moment.",
      },
      {
        status: 200,
        headers: PRIVATE_NO_STORE_HEADERS,
      },
    );
  }
}
