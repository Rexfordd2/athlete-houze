/**
 * Athlete-supplied film and recruiting-profile links.
 *
 * These records are not integrations. `INTEGRATION_REGISTRY` is unchanged.
 * A public URL is an external link. An athlete-typed label is imported
 * evidence. Neither one is a live data sync.
 */

export const PORTFOLIO_LINK_PROVIDERS = ["hudl", "sportsrecruits"] as const;

export type PortfolioProvider = (typeof PORTFOLIO_LINK_PROVIDERS)[number];

export const PORTFOLIO_PROVIDER_LABELS: Record<PortfolioProvider, string> = {
  hudl: "Hudl",
  sportsrecruits: "SportsRecruits",
};

/**
 * The four labels a recruiting source is allowed to wear.
 *
 * `connected_approved_sync` is named so a caller cannot invent a fifth word
 * for it. No function in this module returns it.
 */
export const PORTFOLIO_RELATIONSHIP_LABELS = {
  external_link_only: "External link only",
  athlete_authorized_imported_evidence: "Athlete-authorized imported evidence",
  connected_approved_sync: "Connected with real approved data sync",
  unavailable_planned: "Unavailable / planned",
} as const;

export type PortfolioRelationship = keyof typeof PORTFOLIO_RELATIONSHIP_LABELS;

/** Relationships a saved record is allowed to wear. */
export type AssignedRelationship = Extract<
  PortfolioRelationship,
  "external_link_only" | "athlete_authorized_imported_evidence"
>;

export type PortfolioActorRole = "athlete" | "guardian" | "coach";

export interface PortfolioActor {
  userId: string;
  role: PortfolioActorRole;
  /** The athlete this request claims to be about. */
  athleteId: string;
  /** Athletes this user is allowed to touch. */
  authorizedAthleteIds: readonly string[];
}

export interface PortfolioConsent {
  athleteId: string;
  grantedAt: string | null;
  grantedByUserId: string | null;
  grantedByRole: "athlete" | "guardian" | null;
  revokedAt: string | null;
}

export interface ImportedPortfolioFact {
  statement: string;
  capturedAt: string;
  suppliedByUserId: string;
  suppliedByRole: "athlete" | "guardian";
  /** The only thing this import verifies. */
  verified: "athlete_typed_this_label";
  verifiedExplanation: string;
  /** The fact expires here and must be rechecked by the athlete. */
  recheckBy: string;
  expiresAt: string;
}

export interface PortfolioLinkRecord {
  id: string;
  athleteId: string;
  provider: PortfolioProvider;
  relationship: AssignedRelationship;
  canonicalUrl: string;
  embedUrl: string | null;
  capturedAt: string;
  suppliedByUserId: string;
  suppliedByRole: "athlete" | "guardian";
  recheckBy: string;
  expiresAt: string;
  brokenAt: string | null;
  removedAt: string | null;
  importFact: ImportedPortfolioFact | null;
}

export interface PortfolioLinkState {
  consents: PortfolioConsent[];
  records: PortfolioLinkRecord[];
}

export type PortfolioDenial =
  | "permission_absent"
  | "consent_required"
  | "consent_withdrawn"
  | "duplicate_record"
  | "malicious_url"
  | "recruiting_claim_requires_direct_evidence"
  | "not_found"
  | "invalid_statement";

export type PortfolioMutation<T> =
  | { ok: true; state: PortfolioLinkState; value: T }
  | {
      ok: false;
      state: PortfolioLinkState;
      reason: PortfolioDenial;
      detail: string;
    };

export type PortfolioLinkStanding = "ok" | "stale" | "broken";

export interface PortfolioLinkProjection {
  id: string;
  provider: PortfolioProvider;
  providerLabel: string;
  relationship: AssignedRelationship;
  relationshipLabel: string;
  providerSync: "unavailable_planned";
  providerSyncLabel: "Unavailable / planned";
  canonicalUrl: string;
  embedUrl: string | null;
  capturedAt: string;
  suppliedByLabel: string;
  standing: PortfolioLinkStanding;
  verified: string;
  recheckBy: string;
  expiresAt: string;
  recheckPath: string;
  importStatement: string | null;
}

/**
 * The same five questions as an ecosystem handoff, answered inside Athlete Houze.
 *
 * This is not a `HandoffProvider`. Hudl and SportsRecruits are not in the
 * integration registry, so they cannot be an outbound product handoff.
 */
export interface PortfolioNextAction {
  id: string;
  taskLabel: string;
  reason: string;
  completionDefinition: string;
  relationship: AssignedRelationship | "unavailable_planned";
  relationshipLabel: string;
  providerSync: "unavailable_planned";
  providerSyncLabel: "Unavailable / planned";
  syncExplanation: string;
  returnInstruction: string;
  manualFallback: string;
  /** Rebuilt canonical URL the athlete may open. Null when there is nothing saved. */
  referralUrl: string | null;
  /** Always false. Opening a tab or saying "I did it" does not finish the step. */
  selfReportCompletes: false;
}

export interface PortfolioProjection {
  athleteId: string;
  consent: "missing" | "current" | "withdrawn";
  records: PortfolioLinkProjection[];
  nextAction: PortfolioNextAction;
  canSave: boolean;
  canImport: boolean;
  canRemove: boolean;
}

export interface PortfolioActionResult {
  ok: boolean;
  detail: string;
}
