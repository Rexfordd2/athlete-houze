import { NextResponse } from "next/server";
import {
  buildSessionResumeSummary,
  isSessionResumable,
} from "@/lib/recruiting-board/session-resume";
import { loadSession } from "@/lib/recruiting-board/session-store";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("sessionId")?.trim();

  if (!sessionId) {
    return NextResponse.json({ error: "Session id is required." }, { status: 400 });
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
