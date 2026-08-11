/**
 * Guardian-controlled account foundation (server surface).
 *
 * Product model: 13+ guardian-controlled accounts.
 * Private saving: BLOCKED behind fail-closed flags and legal/migration gates.
 * In-memory adapter: tests only — not production persistence.
 */

import "server-only";

export * from "./feature-flags";
export * from "./types";
export * from "./age-band-entry";
export * from "./permissions";
export * from "./notices";
export * from "./legal-document-gate";
export * from "./consent-scopes";
export * from "./consent-ledger";
export * from "./persistence-gate";
export * from "./eligibility";
export * from "./invitation";
export * from "./invitation-delivery";
export * from "./privacy-request-statuses";
export * from "./privacy-requests";
export * from "./ownership-transition";
export * from "./redaction";
export * from "./repository";
export * from "./memory-repository";
export * from "./authorization";
export * from "./readiness";
export * from "./family-onboarding";
