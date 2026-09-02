import { NextResponse } from "next/server";
import { z } from "zod";
import { ownershipErrorResponse, requireApiOwnedSession } from "@/lib/auth/api-guards";
import {
  isFitMapSafeEvent,
  recordFitMapSafeEvent,
} from "@/lib/fitmap/experience/events";
import { normalizeRecruitingSessionId } from "@/lib/recruiting-board/session-id";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

const bodySchema = z.object({
  event: z.string(),
});

export async function POST(request: Request, context: RouteContext) {
  const { sessionId: raw } = await context.params;
  const sessionId = normalizeRecruitingSessionId(raw);
  if (!sessionId) {
    return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  }
  try {
    await requireApiOwnedSession(sessionId, "read", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success || !isFitMapSafeEvent(parsed.data.event)) {
    return NextResponse.json({ error: "Unknown event." }, { status: 400 });
  }
  recordFitMapSafeEvent(parsed.data.event);
  return NextResponse.json({ ok: true });
}
