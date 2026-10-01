/**
 * Classifies a failed recruiting-session load so recovery matches the actual
 * cause.
 *
 * The rule that matters: a transient failure must never discard the athlete's
 * stored session or push them into a fresh intake. Only a response that proves
 * the session is gone, or is not theirs, clears the stored selector.
 */

export type SessionLoadFailureKind =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "server_error"
  | "network"
  | "malformed";

export interface SessionLoadFailure {
  kind: SessionLoadFailureKind;
  /** Retrying the same session is worth doing. */
  retryable: boolean;
  /** The stored selector is proven wrong and should be forgotten. */
  clearStoredSession: boolean;
  /** Whether an existing board is known to be gone (vs merely unreachable). */
  sessionProvenGone: boolean;
  message: string;
}

const RETRY_MESSAGE =
  "Your board could not be loaded just now. Nothing was changed or deleted — retry in a moment.";

export function classifySessionLoadResponse(status: number): SessionLoadFailure {
  if (status === 401) {
    return {
      kind: "unauthenticated",
      retryable: true,
      // Signing back in should resume the same board.
      clearStoredSession: false,
      sessionProvenGone: false,
      message: "Sign in again to open your saved board.",
    };
  }

  if (status === 403) {
    return {
      kind: "forbidden",
      retryable: false,
      // This selector belongs to another account, so stop offering it here.
      clearStoredSession: true,
      sessionProvenGone: false,
      message: "This board belongs to a different account.",
    };
  }

  if (status === 404 || status === 410) {
    return {
      kind: "not_found",
      retryable: false,
      clearStoredSession: true,
      sessionProvenGone: true,
      message: "That board no longer exists.",
    };
  }

  if (status === 429) {
    return {
      kind: "rate_limited",
      retryable: true,
      clearStoredSession: false,
      sessionProvenGone: false,
      message: "Too many requests right now. Your board is safe — retry shortly.",
    };
  }

  return {
    kind: "server_error",
    retryable: true,
    clearStoredSession: false,
    sessionProvenGone: false,
    message: RETRY_MESSAGE,
  };
}

function isTimeoutError(error: unknown): boolean {
  if (error instanceof DOMException) {
    return error.name === "AbortError" || error.name === "TimeoutError";
  }
  const name = error instanceof Error ? error.name : "";
  return name === "AbortError" || name === "TimeoutError";
}

/** A thrown fetch (offline, DNS, TLS, timeout) is always transient. */
export function classifySessionLoadException(error: unknown): SessionLoadFailure {
  return {
    kind: "network",
    retryable: true,
    clearStoredSession: false,
    sessionProvenGone: false,
    message: isTimeoutError(error)
      ? "That request timed out. Your board is safe — retry in a moment."
      : RETRY_MESSAGE,
  };
}

/** A 200 whose body cannot be used is treated as transient, not as deletion. */
export function malformedSessionPayloadFailure(): SessionLoadFailure {
  return {
    kind: "malformed",
    retryable: true,
    clearStoredSession: false,
    sessionProvenGone: false,
    message: RETRY_MESSAGE,
  };
}
