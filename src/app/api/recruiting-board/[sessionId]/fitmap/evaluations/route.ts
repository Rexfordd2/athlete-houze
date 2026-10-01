import { NextResponse } from "next/server";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
import { FITMAP_EVAL_DISCLAIMER } from "@/lib/fitmap/copy";
import { evaluateFitMapForBoard } from "@/lib/fitmap/engine/evaluate-for-board";
import { preferencesFromIntake } from "@/lib/fitmap/engine/evaluate";
import { evaluateFitMapForBoardV2 } from "@/lib/football/eval-v2/evaluate-for-board";
import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import { getFitMapSnapshotStore } from "@/lib/fitmap/get-snapshot-store";
import { persistFitMapSnapshots } from "@/lib/fitmap/persist-snapshots";
import { getCollegeUniverseStore } from "@/lib/college-universe/get-store";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import {
  InvalidRecruitingSessionIdError,
  normalizeRecruitingSessionId,
} from "@/lib/recruiting-board/session-id";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

function invalidSessionResponse(): NextResponse {
  return NextResponse.json(
    { error: "Invalid session", code: "invalid_session" },
    { status: 400 },
  );
}

/**
 * Derived factor evaluations for the current board shortlist.
 * Computes fresh readings, then appends immutable 0022 snapshots when the
 * schema is ready. Missing 0022 never blocks the derived response.
 */
export async function GET(request: Request, context: RouteContext) {
  const { sessionId: rawSessionId } = await context.params;
  const sessionId = normalizeRecruitingSessionId(rawSessionId);
  if (!sessionId) {
    return invalidSessionResponse();
  }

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

    const targets = session.package?.best25Targets ?? [];
    const schoolsByOrganizationId: Record<
      string,
      {
        city?: string | null;
        state?: string | null;
        institutionType?: string | null;
        ownershipControl?: string | null;
        predominantDegree?: string | null;
        studentPopulation?: number | null;
        campusEnvironment?: string | null;
        avgNetPrice?: number | null;
        completionRate?: number | null;
        retentionRate?: number | null;
        intendedMajors?: string[] | null;
        admissionsUrl?: string | null;
        ipedsUnitid?: string | null;
        lastVerifiedAt?: string | null;
      }
    > = {};
    try {
      const store = getCollegeUniverseStore();
      const keys = [...new Set(targets.map((row) => row.organizationId).filter(Boolean))];
      for (const key of keys) {
        const directInstitution =
          (await store.getInstitutionByPublicKey(key)) ??
          (await store.getInstitutionById(key).catch(() => null));
        const program = directInstitution
          ? null
          : await store.getProgramByPublicKey(key).catch(() => null);
        const institution =
          directInstitution ??
          (program
            ? await store.getInstitutionById(program.institutionId).catch(() => null)
            : null);
        if (!institution) continue;
        schoolsByOrganizationId[key] = {
          city: institution.city,
          state: institution.state,
          institutionType: institution.institutionType,
          ownershipControl: institution.ownershipControl,
          predominantDegree: institution.predominantDegree,
          studentPopulation: institution.studentPopulation,
          campusEnvironment: institution.campusEnvironment,
          avgNetPrice: institution.avgNetPrice,
          completionRate: institution.completionRate,
          retentionRate: institution.retentionRate,
          intendedMajors: institution.intendedMajors,
          admissionsUrl: institution.admissionsUrl,
          ipedsUnitid: institution.ipedsUnitid,
          lastVerifiedAt: institution.lastVerifiedAt,
        };
      }
    } catch {
      // College-universe lookup is additive. Missing facts stay unknown.
    }

    const evaluations = evaluateFitMapForBoard({
      sessionId,
      targets,
      intake: session.intake,
      verifications: session.verifications,
      targetStatuses: session.targetStatuses,
      schoolsByOrganizationId,
    });

    const persisted = await persistFitMapSnapshots({
      store: getFitMapSnapshotStore(),
      sessionId,
      athleteId: session.intake?.athleteId,
      evaluations,
    });

    let footballEvaluations: unknown[] = [];
    try {
      footballEvaluations = await evaluateFitMapForBoardV2({
        sessionId,
        athleteId: isOwnedAthleteUuid(access.athleteId) ? access.athleteId : null,
        targets: targets.map((target) => ({
          id: target.id,
          organizationId: target.organizationId,
          organizationName: target.organizationName,
        })),
        v1InputForTarget: (targetId) => {
          const snapshot = evaluations.find((row) => row.targetId === targetId);
          if (!snapshot) return null;
          const target = targets.find((row) => row.id === targetId);
          return {
            preferences: preferencesFromIntake(session.intake),
            program: {
              sport: "football",
              division: target?.opportunityLevel ?? null,
              verificationStatus: target?.verificationStatus ?? "unverified",
            },
            school: target?.organizationId
              ? schoolsByOrganizationId[target.organizationId] ?? null
              : null,
            boardTarget: {
              targetId,
              organizationName: target?.organizationName ?? snapshot.organizationName ?? "",
            },
          };
        },
      });
    } catch {
      footballEvaluations = [];
    }

    return NextResponse.json({
      sessionId,
      evaluations,
      footballEvaluations,
      persistedCount: persisted.saved.length,
      persistStatus: persisted.skippedReason,
      disclaimer: FITMAP_EVAL_DISCLAIMER,
    });
  } catch (error) {
    if (
      error instanceof InvalidRecruitingSessionIdError ||
      (error instanceof Error && error.name === "InvalidRecruitingSessionIdError")
    ) {
      return invalidSessionResponse();
    }
    return recruitingBoardStoreErrorResponse(error, "Could not evaluate FitMap factors.");
  }
}
