import { NextResponse } from "next/server";
import { z } from "zod";
import {
  gateBoardSummaryForClient,
  loadOwnedBoardSummary,
} from "@/lib/recruiting-board/load-owned-board-summary";
import { updateWeeklyTrackerDay } from "@/lib/recruiting-board/session-store";
import { isWeeklyTrackerDayId, isWeeklyTrackerStatus } from "@/lib/recruiting-board/weekly-tracker";
import { tryRecruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import {
  assertRecruitingBoardAthleteMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";

const bodySchema = z.object({
  dayId: z.string().min(1),
  status: z.enum(["not_started", "in_progress", "done"]).optional(),
  notes: z.string().max(500).optional(),
  userId: z.string().optional(),
  athleteId: z.string().optional(),
});

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertRecruitingBoardAthleteMutationsAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  const { sessionId } = await context.params;

  try {
    await requireApiOwnedSession(sessionId, "write", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid tracker payload." }, { status: 400 });
  }

  if (!isWeeklyTrackerDayId(body.dayId)) {
    return NextResponse.json({ error: "Unknown tracker day." }, { status: 400 });
  }

  if (body.status !== undefined && !isWeeklyTrackerStatus(body.status)) {
    return NextResponse.json({ error: "Invalid tracker status." }, { status: 400 });
  }

  if (body.status === undefined && body.notes === undefined) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  try {
    const updated = await updateWeeklyTrackerDay(sessionId, body.dayId, {
      status: body.status,
      notes: body.notes,
    });

    if (!updated) {
      return NextResponse.json({ error: "Could not save tracker." }, { status: 500 });
    }

    const summary = await loadOwnedBoardSummary(sessionId, { surface: "plan" });
    if (!summary) {
      return NextResponse.json({ error: "Could not save tracker." }, { status: 500 });
    }

    return NextResponse.json(gateBoardSummaryForClient(summary));
  } catch (error) {
    return (
      tryRecruitingBoardStoreErrorResponse(error) ??
      NextResponse.json(
        { error: redactErrorForClient(error, "Could not save tracker.") },
        { status: 400 },
      )
    );
  }
}
