import "server-only";

import type {
  RecruitingEngineBuildRequest,
  RecruitingEngineError,
} from "./recruiting-engine-contract";
import {
  engineResultToParsedWeeklyPackage,
  parsedWeeklyPackageToEngineResult,
} from "./recruiting-engine-contract";
import type { ParsedWeeklyPackage } from "./types";

export interface RecruitingEngineBuildContext {
  sessionId: string;
  onLog?: (line: string) => void | Promise<void>;
}

export type RecruitingEngineBuildSuccess = {
  ok: true;
  package: ParsedWeeklyPackage;
};

export type RecruitingEngineBuildFailure = {
  ok: false;
  error: RecruitingEngineError;
};

export type RecruitingEngineBuildOutcome =
  | RecruitingEngineBuildSuccess
  | RecruitingEngineBuildFailure;

export interface RecruitingEngineAdapter {
  mode: "local" | "external" | "dev_seed";
  buildPackage(
    request: RecruitingEngineBuildRequest,
    context: RecruitingEngineBuildContext,
  ): Promise<RecruitingEngineBuildOutcome>;
}

export function buildEngineSuccess(
  pkg: ParsedWeeklyPackage,
): RecruitingEngineBuildSuccess {
  return { ok: true, package: pkg };
}

export function buildEngineFailure(
  error: RecruitingEngineError,
): RecruitingEngineBuildFailure {
  return { ok: false, error };
}

export function buildEngineFailureFromMessage(
  publicError: string,
  internalErrorCode: string,
  retryable = false,
): RecruitingEngineBuildFailure {
  return buildEngineFailure({
    public_error: publicError,
    internal_error_code: internalErrorCode,
    retryable,
  });
}

export function normalizeEnginePackageResult(
  pkg: ParsedWeeklyPackage,
): ParsedWeeklyPackage {
  const normalized = engineResultToParsedWeeklyPackage(
    parsedWeeklyPackageToEngineResult(pkg),
    pkg.parsedAt,
  );
  return {
    ...normalized,
    // Keep operator-only docs on server-side packages; the external
    // contract omits them, but local/dev_seed still store them for diagnostics.
    targetExpansionReportMd: pkg.targetExpansionReportMd,
    readmeWeeklyUseMd: pkg.readmeWeeklyUseMd,
  };
}
