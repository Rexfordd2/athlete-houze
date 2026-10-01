import { NextResponse } from "next/server";
import { z } from "zod";
import {
  gateBoardSummaryForClient,
  loadOwnedBoardSummary,
} from "@/lib/recruiting-board/load-owned-board-summary";
import { updateTargetWorkflowStatus } from "@/lib/recruiting-board/session-store";
import { isTargetWorkflowStatus } from "@/lib/recruiting-board/target-status";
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
  targetId: z.string().min(1),
  status: z.string().min(1),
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
    return NextResponse.json({ error: "Invalid target status payload." }, { status: 400 });
  }

  if (!isTargetWorkflowStatus(body.status)) {
    return NextResponse.json({ error: "Unknown target status." }, { status: 400 });
  }

  try {
    const updated = await updateTargetWorkflowStatus(sessionId, body.targetId, body.status);
    if (!updated) {
      return NextResponse.json({ error: "Session or target not found." }, { status: 404 });
    }

    const summary = await loadOwnedBoardSummary(sessionId, { surface: "board" });
    if (!summary) {
      return NextResponse.json({ error: "Session or target not found." }, { status: 404 });
    }

    return NextResponse.json(gateBoardSummaryForClient(summary));
  } catch (error) {
    return (
      tryRecruitingBoardStoreErrorResponse(error) ??
      NextResponse.json(
        { error: redactErrorForClient(error, "Could not save target status.") },
        { status: 400 },
      )
    );
  }
}
