import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  assertDemoMutationAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { runHouzeGmOrchestration } from "@/lib/orchestration";

const bodySchema = z.object({
  athleteId: z.string().uuid().optional(),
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
    const result = await runHouzeGmOrchestration(db, {
      athleteId: body.athleteId ?? DEMO_ATHLETE_ID,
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
    return NextResponse.json(
      { error: redactErrorForClient(error, "Orchestration run failed") },
      { status: 500 },
    );
  }
}
