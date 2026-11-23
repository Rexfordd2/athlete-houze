import {
  ProofSprintCaseConflictError,
  ProofSprintReceiptReferenceError,
} from "./store";

/**
 * Text the operator page may render.
 *
 * Domain refusals are written for the operator. Driver, SQL, and credential
 * text stays on the server even when NODE_ENV is not production.
 */
export function operatorClientError(err: unknown, fallback: string): string {
  if (
    err instanceof ProofSprintCaseConflictError ||
    err instanceof ProofSprintReceiptReferenceError
  ) {
    return err.message;
  }
  return fallback;
}
