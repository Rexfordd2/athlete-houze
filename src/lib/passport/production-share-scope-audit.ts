/**
 * Read-only classification for the production Passport share-scope audit.
 * Uses the production runtime parser; does not invent a second SQL definition
 * of validity. Never logs names, emails, tokens, or proof copy.
 */
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  parseApprovedShareScope,
  SHARE_SAFE_VISIBILITIES,
  type ApprovedShareScope,
} from "./approved-share-scope";

export const DEFAULT_AUTHORIZED_SYNTHETIC_ATHLETE_ID =
  "00000000-0000-4000-8000-000000000001";

export type InvalidShareScopeReason =
  | "missing"
  | "not_object"
  | "unsupported_version"
  | "reviewed_fields_not_strings"
  | "cards_missing_or_not_array"
  | "malformed_card_entry";

export type StricterValidScopeFlag =
  | "empty_reviewed_by"
  | "empty_reviewed_at"
  | "empty_cards";

export type IdentityCategory = "synthetic" | "real" | "unknown";

export type ShareScopeClassification =
  | {
      kind: "valid";
      scope: ApprovedShareScope;
      stricter: StricterValidScopeFlag[];
    }
  | {
      kind: "missing_or_invalid";
      reason: InvalidShareScopeReason;
    };

export interface AuditProofCardRow {
  id: string;
  approvalStatus: string;
  visibility: string;
}

export interface AuditReviewEventRow {
  eventType: string;
  metadata?: Record<string, unknown> | null;
}

export interface AuditPassportRow {
  passportId: string;
  athleteId: string;
  metadata: Record<string, unknown> | null;
  displayName?: string | null;
  headline?: string | null;
  activeLinkCount: number;
  proofCards: AuditProofCardRow[];
  reviewEvents: AuditReviewEventRow[];
}

export interface ShareScopeAuditIdentityLists {
  syntheticAthleteIds: readonly string[];
  realAthleteIds: readonly string[];
}

export interface ShareScopeAuditInventory {
  publishedPassports: number;
  activeShareLinks: number;
}

export interface ShareScopeAuditSummary {
  publishedPassports: number;
  activeShareLinks: number;
  publishedWithActiveLink: number;
  validScope: number;
  missingOrInvalidScope: number;
  validPlusInvalidEqualsTotal: boolean;
  distinctAffectedShareableProofCards: number;
  identitySynthetic: number;
  identityReal: number;
  identityUnknown: number;
  nameHeuristicSyntheticOrPreview: number;
  missingScopeWithAnyApprovalEvent: number;
  missingScopeWithContentSpecificReviewEvidence: number;
  stricterEmptyReviewedBy: number;
  stricterEmptyReviewedAt: number;
  stricterEmptyCards: number;
  invalidReasonCounts: Record<InvalidShareScopeReason, number>;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseAuthorizedIdList(value: string | undefined | null): string[] {
  if (!value?.trim()) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const part of value.split(/[\s,]+/)) {
    const id = part.trim().toLowerCase();
    if (!UUID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

export function defaultSyntheticAthleteIds(
  extraFromEnv?: string | undefined | null,
): string[] {
  return parseAuthorizedIdList(
    [DEFAULT_AUTHORIZED_SYNTHETIC_ATHLETE_ID, DEMO_ATHLETE_ID, extraFromEnv ?? ""]
      .filter(Boolean)
      .join(","),
  );
}

export function describeInvalidShareScope(
  metadata: Record<string, unknown> | null | undefined,
): InvalidShareScopeReason {
  const raw = metadata?.approvedShareScope;
  if (raw == null) return "missing";
  if (typeof raw !== "object" || Array.isArray(raw)) return "not_object";
  const scope = raw as Record<string, unknown>;
  if (scope.version !== 1) return "unsupported_version";
  if (typeof scope.reviewedAt !== "string" || typeof scope.reviewedBy !== "string") {
    return "reviewed_fields_not_strings";
  }
  if (!Array.isArray(scope.cards)) return "cards_missing_or_not_array";
  return "malformed_card_entry";
}

export function classifyShareScope(
  metadata: Record<string, unknown> | null | undefined,
): ShareScopeClassification {
  const parsed = parseApprovedShareScope(metadata);
  if (!parsed) {
    return {
      kind: "missing_or_invalid",
      reason: describeInvalidShareScope(metadata),
    };
  }
  const stricter: StricterValidScopeFlag[] = [];
  if (parsed.reviewedBy.trim() === "") stricter.push("empty_reviewed_by");
  if (parsed.reviewedAt.trim() === "") stricter.push("empty_reviewed_at");
  if (parsed.cards.length === 0) stricter.push("empty_cards");
  return { kind: "valid", scope: parsed, stricter };
}

function metadataFlagTrue(
  metadata: Record<string, unknown> | null | undefined,
  key: string,
): boolean {
  return metadata?.[key] === true;
}

export function hasTrustworthySyntheticMetadata(
  metadata: Record<string, unknown> | null | undefined,
): boolean {
  if (!metadata) return false;
  return (
    metadataFlagTrue(metadata, "synthetic") ||
    metadataFlagTrue(metadata, "syntheticFixture") ||
    metadataFlagTrue(metadata, "authorizedSyntheticFixture") ||
    metadataFlagTrue(metadata, "synthetic_test_data") ||
    metadata.fixtureKind === "synthetic"
  );
}

export function nameHeuristicSyntheticOrPreview(
  displayName: string | null | undefined,
  headline: string | null | undefined,
): boolean {
  const name = displayName ?? "";
  const line = headline ?? "";
  return (
    /synthetic share fixture/i.test(name) ||
    /synthetic fixture/i.test(name) ||
    /synthetic fixture/i.test(line) ||
    /^\s*preview\s+/i.test(name)
  );
}

export function classifyIdentity(
  input: {
    athleteId: string;
    metadata: Record<string, unknown> | null | undefined;
  },
  lists: ShareScopeAuditIdentityLists,
): IdentityCategory {
  const athleteId = input.athleteId.trim().toLowerCase();
  const synthetic = new Set(
    lists.syntheticAthleteIds.map((id) => id.trim().toLowerCase()),
  );
  const real = new Set(lists.realAthleteIds.map((id) => id.trim().toLowerCase()));
  const knownSynthetic =
    synthetic.has(athleteId) || hasTrustworthySyntheticMetadata(input.metadata);
  const knownReal = real.has(athleteId);
  if (knownSynthetic && knownReal) return "unknown";
  if (knownSynthetic) return "synthetic";
  if (knownReal) return "real";
  return "unknown";
}

export function classifyReviewEvidence(events: AuditReviewEventRow[]): {
  anyApprovalEvent: boolean;
  contentSpecificShareScopeApproval: boolean;
} {
  let anyApprovalEvent = false;
  let contentSpecificShareScopeApproval = false;
  for (const event of events) {
    if (event.eventType !== "approved") continue;
    anyApprovalEvent = true;
    const metadata = event.metadata ?? {};
    if (
      metadata.action === "approved_share_scope" &&
      Array.isArray(metadata.approvedProofCardIds)
    ) {
      contentSpecificShareScopeApproval = true;
    }
  }
  return { anyApprovalEvent, contentSpecificShareScopeApproval };
}

export function isPotentiallyAffectedShareableCard(card: AuditProofCardRow): boolean {
  return (
    card.approvalStatus === "approved" &&
    (SHARE_SAFE_VISIBILITIES as readonly string[]).includes(card.visibility)
  );
}

function emptyInvalidReasonCounts(): Record<InvalidShareScopeReason, number> {
  return {
    missing: 0,
    not_object: 0,
    unsupported_version: 0,
    reviewed_fields_not_strings: 0,
    cards_missing_or_not_array: 0,
    malformed_card_entry: 0,
  };
}

/**
 * Classify each Passport once. Duplicate rows or multiple active links on the
 * same Passport do not multiply proof-card counts.
 */
export function summarizeShareScopeAudit(
  inventory: ShareScopeAuditInventory,
  rows: AuditPassportRow[],
  lists: ShareScopeAuditIdentityLists,
): ShareScopeAuditSummary {
  const unique = new Map<string, AuditPassportRow>();
  for (const row of rows) {
    const existing = unique.get(row.passportId);
    if (!existing) {
      unique.set(row.passportId, row);
      continue;
    }
    unique.set(row.passportId, {
      ...existing,
      activeLinkCount: Math.max(existing.activeLinkCount, row.activeLinkCount),
      proofCards: existing.proofCards,
      reviewEvents: existing.reviewEvents,
    });
  }

  const invalidReasonCounts = emptyInvalidReasonCounts();
  const affectedCardIds = new Set<string>();
  let validScope = 0;
  let missingOrInvalidScope = 0;
  let identitySynthetic = 0;
  let identityReal = 0;
  let identityUnknown = 0;
  let nameHeuristic = 0;
  let missingScopeWithAnyApprovalEvent = 0;
  let missingScopeWithContentSpecificReviewEvidence = 0;
  let stricterEmptyReviewedBy = 0;
  let stricterEmptyReviewedAt = 0;
  let stricterEmptyCards = 0;

  for (const row of unique.values()) {
    const classification = classifyShareScope(row.metadata);
    const identity = classifyIdentity(row, lists);
    if (identity === "synthetic") identitySynthetic += 1;
    else if (identity === "real") identityReal += 1;
    else identityUnknown += 1;
    if (nameHeuristicSyntheticOrPreview(row.displayName, row.headline)) {
      nameHeuristic += 1;
    }

    if (classification.kind === "valid") {
      validScope += 1;
      if (classification.stricter.includes("empty_reviewed_by")) {
        stricterEmptyReviewedBy += 1;
      }
      if (classification.stricter.includes("empty_reviewed_at")) {
        stricterEmptyReviewedAt += 1;
      }
      if (classification.stricter.includes("empty_cards")) {
        stricterEmptyCards += 1;
      }
      continue;
    }

    missingOrInvalidScope += 1;
    invalidReasonCounts[classification.reason] += 1;
    for (const card of row.proofCards) {
      if (isPotentiallyAffectedShareableCard(card)) {
        affectedCardIds.add(card.id);
      }
    }
    const review = classifyReviewEvidence(row.reviewEvents);
    if (review.anyApprovalEvent) missingScopeWithAnyApprovalEvent += 1;
    if (review.contentSpecificShareScopeApproval) {
      missingScopeWithContentSpecificReviewEvidence += 1;
    }
  }

  const publishedWithActiveLink = unique.size;
  return {
    publishedPassports: inventory.publishedPassports,
    activeShareLinks: inventory.activeShareLinks,
    publishedWithActiveLink,
    validScope,
    missingOrInvalidScope,
    validPlusInvalidEqualsTotal:
      validScope + missingOrInvalidScope === publishedWithActiveLink,
    distinctAffectedShareableProofCards: affectedCardIds.size,
    identitySynthetic,
    identityReal,
    identityUnknown,
    nameHeuristicSyntheticOrPreview: nameHeuristic,
    missingScopeWithAnyApprovalEvent,
    missingScopeWithContentSpecificReviewEvidence,
    stricterEmptyReviewedBy,
    stricterEmptyReviewedAt,
    stricterEmptyCards,
    invalidReasonCounts,
  };
}

export function redactAuditError(error: unknown): string {
  const raw = error instanceof Error ? error.message : "audit_failed";
  return raw
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[redacted_url]")
    .replace(/postgres(?:ql)?:[^\s]+/gi, "[redacted_url]")
    .replace(/\bep-[a-z0-9-]+(?:\.[^\s]+)?/gi, "[redacted_host]")
    .replace(
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
      "[redacted_email]",
    )
    .replace(
      /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
      "[redacted_id]",
    )
    .slice(0, 180);
}
