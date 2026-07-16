import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import {
  assertDemoMutationAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { runHouzeGmOrchestration } from "@/lib/orchestration";
import {
  ownershipErrorResponse,
  requireApiAthleteWrite,
} from "@/lib/auth/api-guards";
import { resolvePrimaryOwnedAthleteId } from "@/lib/auth/page-guards";

const bodySchema = z.object({
  athleteId: z.string().uuid().optional(),
  userId: z.string().optional(),
  runType: z.enum(["daily", "weekly", "manual", "event_triggered"]).default("manual"),
  createActions: z.boolean().optional().default(true),
  createWeeklyReview: z.boolean().optional().default(false),
  createNotificationDrafts: z.boolean().optional().default(true),
  forceFullRun: z.boolean().optional().default(false),
  triggerSource: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    assertDemoMutationAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    void body.userId;
    const owned = await resolvePrimaryOwnedAthleteId();
    const athleteId = body.athleteId ?? owned;
    if (!athleteId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    await requireApiAthleteWrite(athleteId, "recruiting_board");

    const result = await runHouzeGmOrchestration(db, {
      athleteId,
      runType: body.runType,
      triggerSource: body.triggerSource ?? "api_orchestration_run",
      forceFullRun: body.forceFullRun,
      createActions: body.createActions,
      createWeeklyReview: body.createWeeklyReview,
      createNotificationDrafts: body.createNotificationDrafts,
    });

    return NextResponse.json({
      runId: result.runId,
      status: result.status,
      headline: result.gmOutput.headline,
      topPriorities: result.gmOutput.topPriorities,
      selectedSpecialists: result.gmOutput.selectedSpecialists,
      createdActionIds: result.createdActionIds,
      weeklyReviewId: result.weeklyReviewId,
      notificationDraftIds: result.notificationDraftIds,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "OwnershipAuthorizationError" ||
        error.name === "AuthenticationRequiredError" ||
        error.name === "AccountDisabledError")
    ) {
      return ownershipErrorResponse(error);
    }
    return NextResponse.json(
      { error: redactErrorForClient(error, "Orchestration run failed") },
      { status: 500 },
    );
  }
}
