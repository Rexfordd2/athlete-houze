import "server-only";

export type ClaimDiagStage =
  | "action_start"
  | "auth_ready"
  | "claim_lookup"
  | "already_owned"
  | "writes_start"
  | "claim_marked"
  | "audits_done"
  | "action_success"
  | "action_failure";

export type ClaimDiagClassification =
  | "success"
  | "requires_auth"
  | "claim_rejected"
  | "retryable"
  | "unavailable"
  | "duplicate_owned"
  | "error";

function durationBucket(ms: number): string {
  if (ms < 100) return "lt_100ms";
  if (ms < 250) return "lt_250ms";
  if (ms < 500) return "lt_500ms";
  if (ms < 1000) return "lt_1s";
  if (ms < 2500) return "lt_2_5s";
  if (ms < 5000) return "lt_5s";
  return "gte_5s";
}

/**
 * Preview-only structured log. Never includes subjects, tokens, IDs, or SQL.
 */
export function logClaimDiagnostic(input: {
  stage: ClaimDiagStage;
  classification: ClaimDiagClassification;
  startedAtMs: number;
  dbOps?: number;
  duplicate?: boolean;
}): void {
  if (process.env.APP_ENV !== "preview") return;
  if (process.env.VITEST === "true" || process.env.NODE_ENV === "test") return;
  try {
    console.log(
      JSON.stringify({
        event: "save_board_claim",
        stage: input.stage,
        classification: input.classification,
        durationBucket: durationBucket(Date.now() - input.startedAtMs),
        dbOps: typeof input.dbOps === "number" ? input.dbOps : undefined,
        duplicate: input.duplicate === true ? true : undefined,
        env: "preview",
      }),
    );
  } catch {
    // never throw from diagnostics
  }
}
