import type { ClientRecruitingPackage, RecruitingJobStage } from "./types";
import { isRecruitingBuildSuccessStatus } from "./types";
import { RECRUITING_GUIDANCE } from "./recruiting-guidance";

export const ATHLETE_BUILD_STEPS = [
  "Saving your recruiting profile",
  "Searching matching programs",
  "Building your Best 25 board",
  "Checking contact paths",
  "Preparing your draft center",
  "Creating your weekly plan",
  "Final safety check",
] as const;

export const BUILD_PATIENCE_MESSAGE = "This can take a few minutes.";

export const BUILD_SAFETY_REMINDER = RECRUITING_GUIDANCE.buildProgress;

export const BUILD_FAILURE_MESSAGE =
  "The board did not finish building. You can try again or ask a coach/admin to review.";

/** Maps internal job stages to the active athlete-facing step (1–7). */
const STAGE_TO_ACTIVE_STEP: Record<RecruitingJobStage, number> = {
  queued: 1,
  writing_csv: 2,
  backup_lake: 3,
  building_map: 4,
  building_package: 5,
  parsing_outputs: 6,
  done: 7,
};

export type AthleteBuildStepStatus = "complete" | "active" | "pending";

export interface AthleteBuildStepView {
  label: (typeof ATHLETE_BUILD_STEPS)[number];
  status: AthleteBuildStepStatus;
}

export interface AthleteBuildProgressView {
  steps: AthleteBuildStepView[];
  activeStepIndex: number;
  statusText: string;
  isRunning: boolean;
  isFailed: boolean;
  isDone: boolean;
}

export function resolveActiveAthleteStep(
  stage: RecruitingJobStage,
  status: ClientRecruitingPackage["status"],
): number {
  if (isRecruitingBuildSuccessStatus(status)) {
    return ATHLETE_BUILD_STEPS.length;
  }
  if (status === "failed") {
    return STAGE_TO_ACTIVE_STEP[stage] ?? 1;
  }
  return STAGE_TO_ACTIVE_STEP[stage] ?? 1;
}

export function buildAthleteProgressSteps(
  activeStep: number,
  status: ClientRecruitingPackage["status"],
): AthleteBuildStepView[] {
  const cappedActive = isRecruitingBuildSuccessStatus(status)
    ? ATHLETE_BUILD_STEPS.length + 1
    : Math.min(Math.max(activeStep, 1), ATHLETE_BUILD_STEPS.length);

  return ATHLETE_BUILD_STEPS.map((label, index) => {
    const stepNumber = index + 1;
    if (isRecruitingBuildSuccessStatus(status) || stepNumber < cappedActive) {
      return { label, status: "complete" as const };
    }
    if (stepNumber === cappedActive && status !== "failed") {
      return { label, status: "active" as const };
    }
    if (stepNumber === cappedActive && status === "failed") {
      return { label, status: "active" as const };
    }
    return { label, status: "pending" as const };
  });
}

export function getAthleteBuildProgressView(
  data: Pick<ClientRecruitingPackage, "status" | "stage" | "failure">,
): AthleteBuildProgressView {
  const activeStepIndex = resolveActiveAthleteStep(data.stage, data.status);
  const steps = buildAthleteProgressSteps(activeStepIndex, data.status);
  const activeStep = steps.find((step) => step.status === "active");

  const isRunning = data.status === "pending" || data.status === "running";
  const isFailed = data.status === "failed";
  const isDone = isRecruitingBuildSuccessStatus(data.status);

  let statusText: string = activeStep?.label ?? ATHLETE_BUILD_STEPS[0];
  if (isDone) {
    statusText =
      data.status === "completed_empty"
        ? "No matching schools yet"
        : "Your board is ready!";
  }
  if (isFailed) {
    statusText = data.failure?.userMessage ?? "We could not finish your board";
  }
  if (isRunning && data.stage === "queued") {
    statusText = "Getting started…";
  }

  return {
    steps,
    activeStepIndex,
    statusText,
    isRunning,
    isFailed,
    isDone,
  };
}
