import { NextResponse } from "next/server";
import { z } from "zod";
import {
  runRecruitingBoardBuild,
  startRecruitingBoardBuild,
} from "@/lib/recruiting-board/build-package";
import {
  buildAthleteIdFromIntake,
  recruitingIntakeSchema,
  toRecruitingIntakeInput,
} from "@/lib/recruiting-board/intake-schema";
import {
  assertRecruitingEngineReady,
  resolveRecruitingEngineMode,
  sourceTypeForEngineMode,
} from "@/lib/recruiting-board/recruiting-engine-adapter";
import { createSession, loadSession } from "@/lib/recruiting-board/session-store";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import { gatePackageForClient } from "@/lib/recruiting-board/safety-gates";
import {
  assertRecruitingBoardBuildsAllowed,
  RecruitingBoardBuildConfigError,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";

const bodySchema = recruitingIntakeSchema;

export async function POST(request: Request) {
  try {
    assertRecruitingBoardBuildsAllowed();
  } catch (err) {
    const status = err instanceof RecruitingBoardBuildConfigError ? 503 : 403;
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status },
    );
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (error) {
    const message =
      error instanceof z.ZodError
        ? error.issues[0]?.message ?? "Invalid form data."
        : "Invalid request body.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    const engineMode = resolveRecruitingEngineMode();
    const modeError = assertRecruitingEngineReady(engineMode);
    if (modeError) {
      return NextResponse.json(
        { error: modeError.public_error },
        { status: 503 },
      );
    }

    const athleteId = buildAthleteIdFromIntake();
    const intake = toRecruitingIntakeInput(body, athleteId);
    const session = await createSession(intake, {
      sourceType: sourceTypeForEngineMode(engineMode),
    });

    if (engineMode === "external") {
      // Await job creation so the session has a durable external_job_id before
      // the client starts polling. Long-running completion still happens on GET.
      await runRecruitingBoardBuild(session.id);
    } else {
      startRecruitingBoardBuild(session.id);
    }

    const latest = (await loadSession(session.id)) ?? session;

    return NextResponse.json(
      gatePackageForClient(
        latest.id,
        latest.status,
        latest.stage,
        latest.package,
        latest.verifications,
        latest.enginePublicError ?? latest.error,
        latest.weeklyTracker,
        latest.targetStatuses,
      ),
      { status: 202 },
    );
  } catch (error) {
    return recruitingBoardStoreErrorResponse(error, "Could not start your board build.");
  }
}
