import { buildFitMapView } from "../build-fitmap-view";
import {
  athleteProofFromIntake,
  boardTargetToEngineInput,
  evaluateFitMap,
  preferencesFromIntake,
} from "./evaluate";
import type { FitMapEvaluationSnapshot } from "./types";
import type { RecruitingIntakeInput, RecruitingTarget, TargetStatusMap, UrlVerification } from "@/lib/recruiting-board/types";

export function evaluateFitMapForBoard(input: {
  sessionId: string;
  targets?: RecruitingTarget[] | null;
  intake?: RecruitingIntakeInput | null;
  verifications?: UrlVerification[] | null;
  targetStatuses?: TargetStatusMap | null;
  schoolsByOrganizationId?: Record<
    string,
    NonNullable<import("./types").EvaluateFitMapInput["school"]>
  > | null;
  now?: Date;
}): FitMapEvaluationSnapshot[] {
  const view = buildFitMapView({
    sessionId: input.sessionId,
    targets: input.targets,
    verifications: input.verifications,
    targetStatuses: input.targetStatuses,
    sourceMode: "public_matcher",
    athleteGpa: input.intake?.academicGpaOptional,
  });
  if (view.kind !== "ready") return [];

  const preferences = preferencesFromIntake(input.intake);
  const athleteProof = athleteProofFromIntake(input.intake);

  return view.shortlist.map((item) => {
    const target = (input.targets ?? []).find((row) => row.id === item.targetId);
    const mapped = target
      ? boardTargetToEngineInput(target)
      : {
          boardTarget: {
            targetId: item.targetId,
            organizationName: item.organizationName,
            organizationId: null,
            opportunityLevel: null,
            sourceUrl: null,
            sourceVerification: item.sourceVerification,
            lastVerifiedDate: item.lastVerifiedDate,
            stale: false,
          },
          program: {
            sport: "football",
            verificationStatus: "unverified",
          },
        };

    return evaluateFitMap({
      preferences,
      athleteProof,
      program: mapped.program,
      boardTarget: mapped.boardTarget,
      school: target?.organizationId
        ? input.schoolsByOrganizationId?.[target.organizationId] ?? null
        : null,
      now: input.now,
    });
  });
}
