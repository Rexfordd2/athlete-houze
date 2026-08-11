import { NextResponse } from "next/server";
import {
  buildLegalOnboardingStatusResult,
  normalizeLegalOnboardingStatusResult,
  retryableLegalStatusError,
} from "@/lib/privacy/legal-onboarding-status";
import {
  checkRateLimit,
  clientKeyFromRequest,
} from "@/lib/security/rate-limit";

/**
 * Lightweight authenticated-or-anonymous legal document status for Save Board.
 *
 * Intentionally lives under `/api/football/*` so middleware skips Clerk CPU work.
 * Reads only LEGAL_* env configuration — no Neon, no ownership, no recruiting
 * package, no ranking, no board/session hydration. Always returns a small
 * serializable DTO and fails closed.
 */
export async function GET(request: Request) {
  try {
    const ip =
      request.headers.get("cf-connecting-ip") ??
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      null;
    const limited = checkRateLimit(
      clientKeyFromRequest({ ip, route: "football-legal-status" }),
      { limit: 60, windowMs: 60_000 },
    );
    if (!limited.ok) {
      return NextResponse.json(
        retryableLegalStatusError("legal_status_unavailable"),
        { status: 429 },
      );
    }

    const result = normalizeLegalOnboardingStatusResult(
      buildLegalOnboardingStatusResult(process.env),
    );
    return NextResponse.json(result, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      retryableLegalStatusError("legal_status_unavailable"),
      { status: 200 },
    );
  }
}
