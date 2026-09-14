import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
  schemaNotReadyJsonResponse,
} from "@/lib/auth/api-guards";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import {
  assertRecruitingBoardAthleteMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import {
  FOOTBALL_IDENTITY_INTRO,
  FootballIdentityOwnershipError,
  FootballIdentityValidationError,
  publicFootballIdentityView,
} from "@/lib/football/identity";
import { getFootballIdentityStore } from "@/lib/football/identity/get-store";
import { parseFootballPositionId } from "@/lib/football/taxonomy-v1";
import { isFootballIdentityEvidenceState, parseFootballIdentityRating } from "@/lib/football/identity/types";
import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import {
  InvalidRecruitingSessionIdError,
  normalizeRecruitingSessionId,
} from "@/lib/recruiting-board/session-id";
import { tryRecruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

const patchSchema = z.object({
  primaryPosition: z.string().nullable().optional(),
  secondaryPositions: z.array(z.string()).optional(),
  includeSpecialTeams: z.boolean().optional(),
  ratings: z
    .array(
      z.object({
        taxonomyKey: z.string().min(1),
        rating: z.number().int().min(0).max(5),
        evidenceState: z.string().optional(),
      }),
    )
    .optional(),
});

function invalidSessionResponse(): NextResponse {
  return NextResponse.json(
    { error: "Invalid session", code: "invalid_session" },
    { status: 400 },
  );
}

function identityErrorResponse(error: unknown, fallback: string): NextResponse {
  if (isSchemaNotReadyError(error)) return schemaNotReadyJsonResponse();
  if (error instanceof FootballIdentityValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof FootballIdentityOwnershipError) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (
    error instanceof InvalidRecruitingSessionIdError ||
    (error instanceof Error && error.name === "InvalidRecruitingSessionIdError")
  ) {
    return invalidSessionResponse();
  }
  return (
    tryRecruitingBoardStoreErrorResponse(error) ??
    NextResponse.json({ error: redactErrorForClient(error, fallback) }, { status: 400 })
  );
}

export async function GET(request: Request, context: RouteContext) {
  const { sessionId: rawSessionId } = await context.params;
  const sessionId = normalizeRecruitingSessionId(rawSessionId);
  if (!sessionId) return invalidSessionResponse();

  let access;
  try {
    access = await requireApiOwnedSession(sessionId, "read", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  try {
    const session = await getRecruitingSessionStore().getSession(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const owner = {
      athleteId: isOwnedAthleteUuid(access.athleteId) ? access.athleteId : null,
      sessionId,
    };
    const profile = await getFootballIdentityStore().getByOwner(owner);
    return NextResponse.json({
      sessionId,
      intro: FOOTBALL_IDENTITY_INTRO,
      profile: profile ? publicFootballIdentityView(profile) : null,
    });
  } catch (error) {
    return identityErrorResponse(error, "Could not load Football Identity.");
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertRecruitingBoardAthleteMutationsAllowed();
  } catch (err) {
    return NextResponse.json({ error: redactErrorForClient(err) }, { status: 403 });
  }

  const { sessionId: rawSessionId } = await context.params;
  const sessionId = normalizeRecruitingSessionId(rawSessionId);
  if (!sessionId) return invalidSessionResponse();

  let access;
  try {
    access = await requireApiOwnedSession(sessionId, "write", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  try {
    const session = await getRecruitingSessionStore().getSession(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const json = await request.json();
    const parsed = patchSchema.parse(json);
    const primaryPosition =
      parsed.primaryPosition === undefined
        ? undefined
        : parsed.primaryPosition
          ? parseFootballPositionId(parsed.primaryPosition)
          : null;
    if (parsed.primaryPosition && primaryPosition === null) {
      return NextResponse.json({ error: "Unknown primary position." }, { status: 400 });
    }
    const ratings = (parsed.ratings ?? []).map((row) => {
      const rating = parseFootballIdentityRating(row.rating);
      if (rating == null) throw new FootballIdentityValidationError("Invalid rating.");
      const evidenceState = row.evidenceState;
      if (evidenceState != null && !isFootballIdentityEvidenceState(evidenceState)) {
        throw new FootballIdentityValidationError("Invalid evidence state.");
      }
      return {
        taxonomyKey: row.taxonomyKey,
        rating,
        evidenceState,
      };
    });
    const profile = await getFootballIdentityStore().save({
      athleteId: isOwnedAthleteUuid(access.athleteId) ? access.athleteId : null,
      sessionId,
      primaryPosition,
      secondaryPositions: parsed.secondaryPositions
        ?.map((value) => parseFootballPositionId(value))
        .filter((value): value is NonNullable<typeof value> => Boolean(value)),
      includeSpecialTeams: parsed.includeSpecialTeams,
      ratings,
    });
    return NextResponse.json({
      sessionId,
      profile: publicFootballIdentityView(profile),
    });
  } catch (error) {
    return identityErrorResponse(error, "Could not save Football Identity.");
  }
}
