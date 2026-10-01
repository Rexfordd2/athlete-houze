import { selectTop5ToVerify } from "./target-board";
import type {
  AthleteFacingWeeklyPackage,
  ClientRecruitingPackage,
  RecruitingJobStatus,
  RecruitingTarget,
  TargetStatusProgress,
  UrlVerification,
} from "./types";

export type RecruitingNextActionPage = "board" | "drafts" | "plan";

export type NextRecruitingActionStage =
  | "finish_intake"
  | "wait_for_build"
  | "build_failed"
  | "verify_first_source"
  | "verify_top5_remaining"
  | "verify_best25_remaining"
  | "unlock_drafts"
  | "personalize_first_draft"
  | "send_first_message"
  | "check_back_follow_up";

export interface NextRecruitingAction {
  stage: NextRecruitingActionStage;
  message: string;
}

export interface NextRecruitingActionInput {
  sessionId: string | null;
  status?: RecruitingJobStatus;
  package: AthleteFacingWeeklyPackage | null;
  verifications: UrlVerification[];
  verificationProgress: {
    total: number;
    verified: number;
    allVerified: boolean;
  };
  targetStatusProgress: TargetStatusProgress;
}

export interface Top5VerificationProgress {
  total: number;
  verified: number;
}

export function countTop5VerificationProgress(
  targets: RecruitingTarget[],
  verifications: UrlVerification[],
): Top5VerificationProgress {
  const top5 = selectTop5ToVerify(targets);
  const verifiedIds = new Set(verifications.map((verification) => verification.targetId));
  return {
    total: top5.length,
    verified: top5.filter((target) => verifiedIds.has(target.id)).length,
  };
}

export function getNextRecruitingAction(
  input: NextRecruitingActionInput,
  options: { page?: RecruitingNextActionPage } = {},
): NextRecruitingAction {
  const { page } = options;

  if (!input.sessionId) {
    return {
      stage: "finish_intake",
      message: "Finish your recruiting profile.",
    };
  }

  const status = input.status ?? "pending";

  if (status === "pending" || status === "running") {
    return {
      stage: "wait_for_build",
      message: "Wait while your board builds.",
    };
  }

  if (status === "failed") {
    return {
      stage: "build_failed",
      message: "Try again or ask coach/admin to review.",
    };
  }

  if (!input.package) {
    return {
      stage: "wait_for_build",
      message: "Wait while your board builds.",
    };
  }

  const top5 = countTop5VerificationProgress(
    input.package.best25Targets,
    input.verifications,
  );
  const { allVerified } = input.verificationProgress;

  if (top5.total > 0 && top5.verified === 0) {
    return {
      stage: "verify_first_source",
      message: "Verify your first source link.",
    };
  }

  if (top5.verified > 0 && top5.verified < top5.total) {
    return {
      stage: "verify_top5_remaining",
      message: "Keep verifying your Top 5.",
    };
  }

  if (!allVerified) {
    if (page === "drafts") {
      return {
        stage: "unlock_drafts",
        message: "Finish source verification to unlock drafts.",
      };
    }

    return {
      stage: "verify_best25_remaining",
      message: "Verify remaining Best 25 links.",
    };
  }

  const { draftReady, contactedManually } = input.targetStatusProgress;

  if (draftReady === 0) {
    return {
      stage: "personalize_first_draft",
      message: "Personalize your first message draft.",
    };
  }

  if (contactedManually === 0) {
    return {
      stage: "send_first_message",
      message: "Manually send your first message outside Athlete Houze, then log it.",
    };
  }

  return {
    stage: "check_back_follow_up",
    message: "Check back in 3 to 5 days and update status.",
  };
}

export function getNextRecruitingActionFromClientPackage(
  sessionId: string | null,
  data: ClientRecruitingPackage | null | undefined,
  page: RecruitingNextActionPage,
): NextRecruitingAction {
  return getNextRecruitingAction(
    {
      sessionId,
      status: data?.status,
      package: data?.package ?? null,
      verifications: data?.verifications ?? [],
      verificationProgress: data?.verificationProgress ?? {
        total: 0,
        verified: 0,
        allVerified: false,
      },
      targetStatusProgress: data?.targetStatusProgress ?? {
        total: 0,
        verified: 0,
        draftReady: 0,
        contactedManually: 0,
        followUpNeeded: 0,
        needsReview: 0,
      },
    },
    { page },
  );
}
