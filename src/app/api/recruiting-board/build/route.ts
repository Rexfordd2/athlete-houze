import { NextResponse } from "next/server";
import { z } from "zod";
import { withDbTimeout } from "@/db/client";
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
import {
  checkRateLimit,
  clientKeyFromRequest,
} from "@/lib/security/rate-limit";
import {
  createAnonymousAthleteClaim,
  resolveSignedInUserId,
  getOwnershipStore,
  resolveAuthenticatedBoardOwner,
} from "@/lib/auth";
import { toClientBuildFailure } from "@/lib/recruiting-board/build-failure";
import { validateClaimLimitedIntake } from "@/lib/recruiting-board/limited-claim-board";
import {
  RECRUITING_BOARD_SPORT_UNSUPPORTED_MESSAGE,
  recruitingBoardSupportsSport,
} from "@/lib/recruiting-board/sport-support";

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

  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;
  const limited = checkRateLimit(
    clientKeyFromRequest({ ip, route: "recruiting-build" }),
    { limit: 20, windowMs: 60_000 },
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

    const owner = await resolveAuthenticatedBoardOwner();
    if (owner) {
      const athlete = await getOwnershipStore().findAthleteById(owner.athleteId);
      if (!recruitingBoardSupportsSport(athlete?.primarySport)) {
        return NextResponse.json(
          {
            error: RECRUITING_BOARD_SPORT_UNSUPPORTED_MESSAGE,
            code: "SPORT_NOT_SUPPORTED",
          },
          { status: 409 },
        );
      }
    }
    const signedInUserId = owner?.userId ?? (await resolveSignedInUserId());
    const athleteId = owner?.athleteId ?? buildAthleteIdFromIntake();
    const intake = toRecruitingIntakeInput(body, athleteId);
    if (!owner) {
      const limitedError = validateClaimLimitedIntake(intake);
      if (limitedError) {
        return NextResponse.json(
          {
            error: limitedError.public_error,
            failure: toClientBuildFailure({
              internalErrorCode: limitedError.internal_error_code,
              publicError: limitedError.public_error,
              failedStage: "queued",
            }),
          },
          { status: 400 },
        );
      }
    }
    const session = await withDbTimeout(
      createSession(intake, {
        sourceType: sourceTypeForEngineMode(engineMode),
        authenticatedOwnerUserId: signedInUserId,
      }),
      8_000,
      "create recruiting board session",
    );

    if (engineMode === "external" || !owner) {
      // Await job creation so the session has a durable external_job_id before
      // the client starts polling. Long-running completion still happens on GET.
      // Claim-limited builds are in-process and must finish before the 202.
      await withDbTimeout(
        runRecruitingBoardBuild(session.id),
        12_000,
        "start recruiting board engine job",
      );
    } else {
      startRecruitingBoardBuild(session.id);
    }

    const latest =
      (await withDbTimeout(
        loadSession(session.id),
        6_000,
        "load recruiting board session",
      ).catch(() => null)) ?? session;

    let claimToken: string | undefined;
    if (!owner && !signedInUserId) {
      try {
        const claim = await withDbTimeout(
          createAnonymousAthleteClaim(getOwnershipStore(), {
            recruitingSessionId: latest.id,
            anonymousAthleteKey: athleteId,
          }),
          6_000,
          "create anonymous athlete claim",
        );
        claimToken = claim.claimToken;
      } catch {
        claimToken = undefined;
      }
    }

    return NextResponse.json(
      {
        ...gatePackageForClient(
          latest.id,
          latest.status,
          latest.stage,
          latest.package,
          latest.verifications,
          latest.enginePublicError ?? latest.error,
          latest.weeklyTracker,
          latest.targetStatuses,
          latest.isDevDemo,
          undefined,
          {
            internalErrorCode: latest.engineInternalErrorCode,
            occurredAt: latest.updatedAt,
            athleteId: latest.intake.athleteId,
          },
        ),
        authenticatedOwner: Boolean(signedInUserId),
        ...(claimToken ? { claimToken } : {}),
      },
      { status: 202 },
    );
  } catch (error) {
    return recruitingBoardStoreErrorResponse(
      error,
      "Could not start your board build.",
    );
  }
}
