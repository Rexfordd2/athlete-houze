import type { RecruitingEngineError } from "@/lib/recruiting-board/recruiting-engine-contract";

export function buildPublicError(
  publicError: string,
  internalErrorCode: string,
  retryable: boolean,
): RecruitingEngineError {
  return {
    public_error: publicError,
    internal_error_code: internalErrorCode,
    retryable,
  };
}

export function sanitizeInternalLogMessage(message: string): string {
  return message
    .replace(/[A-Za-z]:\\[^\s]+/g, "[path]")
    .replace(/\/[^\s]+/g, "[path]");
}
