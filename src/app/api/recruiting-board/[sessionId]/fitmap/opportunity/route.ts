import { NextResponse } from "next/server";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import { derivePositionOpportunity } from "@/lib/football/opportunity";
import { deriveRecruitingMomentum } from "@/lib/football/momentum";
import { getOpportunityMomentumStore } from "@/lib/football/opportunity/get-store";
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

  let access;
  try {
    access = await requireApiOwnedSession(sessionId, "read", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  const session = await getRecruitingSessionStore().getSession(sessionId);
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const organizationId = new URL(request.url).searchParams.get("organizationId")?.trim();
  if (!organizationId) {
    return NextResponse.json({ error: "organizationId is required" }, { status: 400 });
  }
  const owned = (session.package?.best25Targets ?? []).some(
    (target) => target.organizationId === organizationId || target.id === organizationId,
  );
  if (!owned) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const owner = {
    athleteId: isOwnedAthleteUuid(access.athleteId) ? access.athleteId : null,
    sessionId,
    organizationId,
  };
  const store = getOpportunityMomentumStore();
  const [evidence, events] = await Promise.all([
    store.listOpportunity(owner),
    store.listMomentum(owner),
  ]);
  return NextResponse.json({
    opportunity: derivePositionOpportunity(evidence),
    momentum: deriveRecruitingMomentum(events),
  });
}
