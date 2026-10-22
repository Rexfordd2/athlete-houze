import "server-only";

import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import { toClientBuildFailure } from "./build-failure";
import type {
  AthleteFacingWeeklyPackage,
  ClientRecruitingPackage,
  MissingProofItem,
  RecruitingJobStage,
  RecruitingJobStatus,
  RecruitingTarget,
  TargetStatusMap,
} from "./types";
import { resolveOwnedBoardReadiness } from "./owned-board-readiness";
import { operatorSourceModeForBuild } from "./source-mode";
import { clientEligibilityPathway } from "./client-eligibility-pathway";
import { createDefaultWeeklyTracker } from "./weekly-tracker";

const PRIVATE_FIELD_KEYS = new Set([
  "best_email",
  "email",
  "phone",
  "parent_email",
  "parent_phone",
  "guardian_phone",
  "home_address",
  "mailing_address",
  "minor_dob",
  "student_id",
]);

function stripPrivateFields(target: RecruitingTarget): RecruitingTarget {
  const out: Record<string, unknown> = { ...target };
  for (const key of PRIVATE_FIELD_KEYS) {
    if (key in out) delete out[key];
  }
  // Nested raw-safe baggage never belongs on the cold client DTO.
  delete out.intakeSnapshot;
  delete out.targetExpansionReportMd;
  delete out.readmeWeeklyUseMd;
  return out as unknown as RecruitingTarget;
}

function statusesFromTargets(targets: RecruitingTarget[]): TargetStatusMap {
  const map: TargetStatusMap = {};
  const updatedAt = new Date(0).toISOString();
  for (const target of targets) {
    map[target.id] = {
      targetId: target.id,
      status: "new",
      updatedAt,
    };
  }
  return map;
}

export type OwnedBoardColdGateInput = {
  sessionId: string;
  status: RecruitingJobStatus;
  stage: RecruitingJobStage;
  isDevDemo: boolean;
  publicError: string | null;
  draftCount: number;
  best25Targets: RecruitingTarget[];
  missingProof?: MissingProofItem[];
  targetStatuses: TargetStatusMap;
  optionalDegraded?: boolean;
  athleteId?: string | null;
  internalErrorCode?: string | null;
  occurredAt?: string | null;
  eligibilityNote?: string | null;
  verifiedRecommendationCount?: number | null;
  withheldCount?: number | null;
  pathwayBest25Count?: number | null;
  pathwayAdditionalCount?: number | null;
};

/**
 * Plain JSON-safe client DTO for the cold first-paint path.
 * No package markdown, drafts, plans, or engine docs.
 */
export function gateOwnedBoardColdClient(
  input: OwnedBoardColdGateInput,
): ClientRecruitingPackage {
  const best25 = input.best25Targets.map(stripPrivateFields);
  const missingProof = input.missingProof ?? [];
  const readiness = resolveOwnedBoardReadiness({
    status: input.status,
    best25Count: best25.length,
    optionalDegraded: input.optionalDegraded,
  });
  const targetStatuses =
    Object.keys(input.targetStatuses).length > 0
      ? input.targetStatuses
      : statusesFromTargets(best25);

  const pkg: AthleteFacingWeeklyPackage | null =
    readiness.hasDurableBoard ||
    best25.length > 0 ||
    missingProof.length > 0 ||
    input.status === "failed"
      ? {
          parsedAt: new Date(0).toISOString(),
          best25Targets: best25,
          additional75Targets: [],
          outreachDrafts: [],
          missingProof,
          pathwaySummary: clientEligibilityPathway({
            eligibilityNote: input.eligibilityNote,
            verifiedRecommendationCount: input.verifiedRecommendationCount,
            withheldCount: input.withheldCount,
            best25Count: input.pathwayBest25Count ?? best25.length,
            additional75Count: input.pathwayAdditionalCount,
          }),
        }
      : null;

  const response: ClientRecruitingPackage = {
    sessionId: input.sessionId,
    status: readiness.clientStatus,
    stage: readiness.hasDurableBoard ? "done" : input.stage,
    isDevDemo: input.isDevDemo ? true : undefined,
    package: pkg,
    verifications: [],
    verificationProgress: {
      total: best25.length,
      verified: 0,
      allVerified: false,
    },
    weeklyTracker: createDefaultWeeklyTracker(),
    targetStatuses,
    targetStatusProgress: {
      total: best25.length,
      verified: 0,
      draftReady: 0,
      contactedManually: 0,
      followUpNeeded: 0,
      needsReview: 0,
    },
    draftCount: input.draftCount,
  };

  if (readiness.state) {
    response.state = readiness.state;
  }

  if (input.optionalDegraded) {
    response.optionalDegraded = true;
  }

  if (input.status === "failed") {
    const failure = toClientBuildFailure({
      internalErrorCode: input.internalErrorCode,
      publicError: input.publicError,
      failedStage: input.stage,
      occurredAt: input.occurredAt,
    });
    response.failure = failure;
    response.error = failure.userMessage;
  }

  if (input.athleteId) {
    response.boardKind = isOwnedAthleteUuid(input.athleteId)
      ? "owned"
      : "claim_limited";
  }
  response.sourceMode = operatorSourceModeForBuild({
    ownedAthlete: response.boardKind === "owned",
    engineUsed: false,
    status: readiness.clientStatus,
    targetCount: best25.length,
  });

  return response;
}
