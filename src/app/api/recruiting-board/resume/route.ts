import { NextResponse } from "next/server";
import {
  buildSessionResumeSummary,
  isSessionResumable,
} from "@/lib/recruiting-board/session-resume";
import { loadSession } from "@/lib/recruiting-board/session-store";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import {
  checkRateLimit,
  clientKeyFromRequest,
} from "@/lib/security/rate-limit";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("sessionId")?.trim();

  if (!sessionId) {
    return NextResponse.json({ error: "Session id is required." }, { status: 400 });
  }

  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;
  const limited = checkRateLimit(
    clientKeyFromRequest({ ip, route: "recruiting-resume" }),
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
    const session = await loadSession(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    if (!isSessionResumable(session)) {
      return NextResponse.json({ error: "Session is too old to resume." }, { status: 410 });
    }

    return NextResponse.json(buildSessionResumeSummary(session));
  } catch (error) {
    return recruitingBoardStoreErrorResponse(error, "Could not load session resume.");
  }
}
