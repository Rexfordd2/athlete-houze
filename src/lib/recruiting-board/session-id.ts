/**
 * Recruiting session selectors are UUIDs. Validate before any Neon query so
 * malformed paths return 400 instead of a Postgres uuid cast 500.
 */
export const RECRUITING_SESSION_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isRecruitingSessionIdFormat(
  value: string | null | undefined,
): boolean {
  const trimmed = value?.trim();
  return Boolean(trimmed && RECRUITING_SESSION_ID_RE.test(trimmed));
}

export function normalizeRecruitingSessionId(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed || !RECRUITING_SESSION_ID_RE.test(trimmed)) return null;
  return trimmed.toLowerCase();
}

/** Malformed session selector — safe public API error (HTTP 400). */
export class InvalidRecruitingSessionIdError extends Error {
  readonly status = 400 as const;
  readonly code = "invalid_session" as const;

  constructor(message = "Invalid session") {
    super(message);
    this.name = "InvalidRecruitingSessionIdError";
  }
}

export function isInvalidUuidDatabaseError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  return /invalid input syntax for type uuid|invalid_text_representation|22P02/i.test(
    raw,
  );
}
