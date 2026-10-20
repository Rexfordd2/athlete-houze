import { NextResponse } from "next/server";
import {
  buildSessionResumeSummary,
  isSessionResumable,
} from "@/lib/recruiting-board/session-resume";
import { getRecruitingSessionStore, loadSession } from "@/lib/recruiting-board/session-store";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import {
  checkRateLimit,
  clientKeyFromRequest,
} from "@/lib/security/rate-limit";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
import {
  findLatestSessionIdForAuthenticatedOwner,
  getCurrentInternalUser,
  getOwnershipStore,
  resolveAuthenticatedBoardOwner,
} from "@/lib/auth";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  let sessionId = searchParams.get("sessionId")?.trim();

  if (!sessionId) {
    try {
      const store = getOwnershipStore();
      const user = await getCurrentInternalUser(store);
      if (!user) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      const owner = await resolveAuthenticatedBoardOwner();
      const ownedLatest = owner
        ? (await getRecruitingSessionStore().listRecentSessions({
            athleteId: owner.athleteId,
            limit: 1,
          }))[0]?.id ?? null
        : null;
      // With an active athlete, never offer a board that belongs to another one.
      sessionId =
        (owner
          ? ownedLatest
          : await findLatestSessionIdForAuthenticatedOwner(user.id)) ?? undefined;
      // "No board yet" is a normal state for a signed-in account, not a missing resource.
      if (!sessionId) {
        return NextResponse.json({ sessionId: null });
      }
    } catch (error) {
      return ownershipErrorResponse(error);
    }
  }

  // Ignore spoofed query userId — identity comes only from Clerk + ownership.
  void searchParams.get("userId");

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
    await requireApiOwnedSession(sessionId, "read", request);

    const session = await loadSession(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (!isSessionResumable(session)) {
      return NextResponse.json({ error: "Session is too old to resume." }, { status: 410 });
    }

    return NextResponse.json(buildSessionResumeSummary(session));
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "OwnershipAuthorizationError" ||
        error.name === "AuthenticationRequiredError" ||
        error.name === "AccountDisabledError")
    ) {
      return ownershipErrorResponse(error);
    }
    return recruitingBoardStoreErrorResponse(error, "Could not load session resume.");
  }
}
