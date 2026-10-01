import { NextResponse } from "next/server";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
import { toPublicProgramObservation } from "@/lib/football/observations";
import { getProgramFootballObservationStore } from "@/lib/football/observations/get-store";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import { normalizeRecruitingSessionId } from "@/lib/recruiting-board/session-id";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const { sessionId: rawSessionId } = await context.params;
  const sessionId = normalizeRecruitingSessionId(rawSessionId);
  if (!sessionId) {
    return NextResponse.json({ error: "Invalid session", code: "invalid_session" }, { status: 400 });
  }

  try {
    await requireApiOwnedSession(sessionId, "read", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  const session = await getRecruitingSessionStore().getSession(sessionId);
  if (!session) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const organizationId = url.searchParams.get("organizationId")?.trim() || null;
  if (!organizationId) {
    return NextResponse.json({ observations: [] });
  }

  const owned = (session.package?.best25Targets ?? []).some(
    (target) => target.organizationId === organizationId || target.id === organizationId,
  );
  if (!owned) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const rows = await getProgramFootballObservationStore().listByProgram({ organizationId });
  return NextResponse.json({
    observations: rows.map((row) => toPublicProgramObservation(row)),
  });
}
