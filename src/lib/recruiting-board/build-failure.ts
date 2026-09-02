import type { RecruitingJobStage } from "./types";

export const CLIENT_BUILD_FAILURE_CODES = [
  "engine_unauthorized",
  "engine_not_configured",
  "engine_unavailable",
  "engine_job_missing",
  "intake_unsupported",
  "build_unexpected",
] as const;

export type ClientBuildFailureCode = (typeof CLIENT_BUILD_FAILURE_CODES)[number];

export const CLIENT_BUILD_NEXT_STEPS = [
  "retry",
  "adjust_intake",
  "complete_setup",
  "use_public_preview",
  "contact_operator",
] as const;

export type ClientBuildNextStep = (typeof CLIENT_BUILD_NEXT_STEPS)[number];

export interface ClientBuildFailure {
  failureCode: ClientBuildFailureCode;
  failedStage: RecruitingJobStage;
  retryable: boolean;
  userMessage: string;
  operatorReference: string;
  occurredAt: string;
  nextStep: ClientBuildNextStep;
}

const INTERNAL_CODE_MAP: Record<
  string,
  Pick<
    ClientBuildFailure,
    "failureCode" | "retryable" | "userMessage" | "operatorReference" | "nextStep"
  >
> = {
  RECRUITING_ENGINE_EXTERNAL_UNAUTHORIZED: {
    failureCode: "engine_unauthorized",
    retryable: false,
    userMessage:
      "The recruiting engine is not authorized in this environment. Retry will not help. Use the public football preview, or contact the operator.",
    operatorReference: "board-engine-auth",
    nextStep: "contact_operator",
  },
  RECRUITING_ENGINE_EXTERNAL_URL_MISSING: {
    failureCode: "engine_not_configured",
    retryable: false,
    userMessage:
      "Recruiting builds are not configured yet. Use the public football preview, or contact the operator.",
    operatorReference: "board-engine-config",
    nextStep: "contact_operator",
  },
  RECRUITING_ENGINE_EXTERNAL_TOKEN_MISSING: {
    failureCode: "engine_not_configured",
    retryable: false,
    userMessage:
      "Recruiting builds are not configured yet. Use the public football preview, or contact the operator.",
    operatorReference: "board-engine-config",
    nextStep: "contact_operator",
  },
  RECRUITING_ENGINE_EXTERNAL_NOT_CONFIGURED: {
    failureCode: "engine_not_configured",
    retryable: false,
    userMessage:
      "Recruiting builds are not configured yet. Use the public football preview, or contact the operator.",
    operatorReference: "board-engine-config",
    nextStep: "contact_operator",
  },
  RECRUITING_ENGINE_LOCAL_BLOCKED_ON_WORKERS: {
    failureCode: "engine_not_configured",
    retryable: false,
    userMessage:
      "Recruiting builds are not available in this environment. Use the public football preview, or contact the operator.",
    operatorReference: "board-engine-config",
    nextStep: "contact_operator",
  },
  RECRUITING_ENGINE_LOCAL_BLOCKED_IN_PRODUCTION: {
    failureCode: "engine_not_configured",
    retryable: false,
    userMessage:
      "Recruiting builds are not available in this environment. Use the public football preview, or contact the operator.",
    operatorReference: "board-engine-config",
    nextStep: "contact_operator",
  },
  RECRUITING_ENGINE_EXTERNAL_NETWORK_ERROR: {
    failureCode: "engine_unavailable",
    retryable: true,
    userMessage:
      "The recruiting engine is temporarily unavailable. You can retry in a moment.",
    operatorReference: "board-engine-network",
    nextStep: "retry",
  },
  RECRUITING_ENGINE_EXTERNAL_UPSTREAM_ERROR: {
    failureCode: "engine_unavailable",
    retryable: true,
    userMessage:
      "The recruiting engine is temporarily unavailable. You can retry in a moment.",
    operatorReference: "board-engine-upstream",
    nextStep: "retry",
  },
  RECRUITING_ENGINE_EXTERNAL_TUNNEL_UNAVAILABLE: {
    failureCode: "engine_unavailable",
    retryable: true,
    userMessage:
      "The recruiting engine is temporarily unavailable. You can retry in a moment.",
    operatorReference: "board-engine-upstream",
    nextStep: "retry",
  },
  RECRUITING_ENGINE_EXTERNAL_POLL_UNEXPECTED: {
    failureCode: "engine_unavailable",
    retryable: true,
    userMessage:
      "We could not finish checking your recruiting board. Please try again.",
    operatorReference: "board-engine-poll",
    nextStep: "retry",
  },
  RECRUITING_ENGINE_EXTERNAL_REQUEST_FAILED: {
    failureCode: "engine_unavailable",
    retryable: true,
    userMessage:
      "We could not start your recruiting board build. Please try again.",
    operatorReference: "board-engine-request",
    nextStep: "retry",
  },
  RECRUITING_ENGINE_EXTERNAL_JOB_ID_MISSING: {
    failureCode: "engine_job_missing",
    retryable: true,
    userMessage:
      "Your recruiting board build could not continue. Please try again.",
    operatorReference: "board-engine-job",
    nextStep: "retry",
  },
  RECRUITING_ENGINE_BUILD_UNEXPECTED: {
    failureCode: "build_unexpected",
    retryable: true,
    userMessage:
      "We could not finish your board. Please try again, or use the public football preview.",
    operatorReference: "board-build-unexpected",
    nextStep: "retry",
  },
  RECRUITING_BOARD_INTAKE_UNSUPPORTED_LEVELS: {
    failureCode: "intake_unsupported",
    retryable: false,
    userMessage:
      "This limited board only covers college football levels in the public registry. Adjust your level selection, or use the public football preview.",
    operatorReference: "board-intake-levels",
    nextStep: "adjust_intake",
  },
};

const DEFAULT_FAILURE: (typeof INTERNAL_CODE_MAP)[string] = {
  failureCode: "build_unexpected",
  retryable: false,
  userMessage:
    "We could not finish your board. Use the public football preview, or contact the operator.",
  operatorReference: "board-build-safe",
  nextStep: "use_public_preview",
};

function looksLikeInternalLeak(value: string): boolean {
  return /stack|traceback|token|postgres|database|uuid|web-athlete|claim|\/Users\/|\/home\/|ECONN|at \w+\s*\(/i.test(
    value,
  );
}

export function toClientBuildFailure(input: {
  internalErrorCode?: string | null;
  publicError?: string | null;
  failedStage?: RecruitingJobStage | null;
  occurredAt?: string | null;
}): ClientBuildFailure {
  const mapped =
    (input.internalErrorCode && INTERNAL_CODE_MAP[input.internalErrorCode]) ||
    inferFromPublicError(input.publicError) ||
    DEFAULT_FAILURE;

  const userMessage =
    input.publicError && !looksLikeInternalLeak(input.publicError)
      ? input.publicError.trim().slice(0, 240)
      : mapped.userMessage;

  return {
    failureCode: mapped.failureCode,
    failedStage: input.failedStage ?? "queued",
    retryable: mapped.retryable,
    userMessage,
    operatorReference: mapped.operatorReference,
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    nextStep: mapped.nextStep,
  };
}

function inferFromPublicError(
  publicError: string | null | undefined,
): (typeof INTERNAL_CODE_MAP)[string] | null {
  if (!publicError?.trim()) return null;
  const text = publicError.toLowerCase();
  if (text.includes("not configured") || text.includes("not authorized")) {
    return INTERNAL_CODE_MAP.RECRUITING_ENGINE_EXTERNAL_NOT_CONFIGURED;
  }
  if (text.includes("temporarily unavailable")) {
    return INTERNAL_CODE_MAP.RECRUITING_ENGINE_EXTERNAL_NETWORK_ERROR;
  }
  if (text.includes("level") && text.includes("adjust")) {
    return INTERNAL_CODE_MAP.RECRUITING_BOARD_INTAKE_UNSUPPORTED_LEVELS;
  }
  return null;
}

export function isSafeClientBuildFailure(
  value: ClientBuildFailure,
): boolean {
  const blob = JSON.stringify(value);
  return !looksLikeInternalLeak(blob);
}
