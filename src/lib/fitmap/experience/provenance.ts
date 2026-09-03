import { isStaleTarget } from "@/lib/recruiting-board/target-board";
import {
  isPublicMatcherMode,
  sourceVerificationLabel,
  type OperatorSourceMode,
} from "@/lib/recruiting-board/source-mode";
import type { RecruitingTarget, UrlVerification } from "@/lib/recruiting-board/types";

export type ProvenanceEvidenceState = "current" | "stale" | "unknown";

export function provenanceEvidenceStateLabel(state: ProvenanceEvidenceState): string {
  if (state === "current") return "Current";
  if (state === "stale") return "Needs recheck";
  return "Unknown";
}
export type ProvenanceEvidenceClass =
  | "public_registry"
  | "family_confirmation"
  | "stored_source_record"
  | "unverified";

export type TargetProvenance = {
  targetId: string;
  organizationName: string;
  sourceProvider: string;
  sourceUrl: string | null;
  retrievedDate: string;
  verifiedDate: string;
  applicableSeason: string;
  staleRecheckDate: string;
  evidenceClass: ProvenanceEvidenceClass;
  evidenceState: ProvenanceEvidenceState;
  lastVerifiedDisplay: string;
  sourceVerification: string;
  familyConfirmed: boolean;
  supportingSources: Array<{
    provider: string;
    role: "preferred" | "supporting";
    evidenceClass: string;
  }>;
};

function asTrimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function parseProvenanceDate(value: unknown): Date | null {
  const raw = asTrimmed(value);
  if (!raw) return null;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed);
}

export function formatProvenanceDate(value: unknown): string {
  const parsed = parseProvenanceDate(value);
  if (!parsed) return "Not recorded";
  return parsed.toISOString().slice(0, 10);
}

export function provenanceEvidenceState(input: {
  target?: RecruitingTarget | null;
  verifiedDate?: unknown;
  recheckAfter?: unknown;
  now?: Date;
}): ProvenanceEvidenceState {
  if (input.target && Array.isArray(input.target.reviewFlags) && isStaleTarget(input.target)) {
    return "stale";
  }
  const verified = parseProvenanceDate(input.verifiedDate);
  if (!verified) return "unknown";
  const recheck = parseProvenanceDate(input.recheckAfter);
  const now = input.now ?? new Date();
  if (recheck && recheck.getTime() <= now.getTime()) return "stale";
  return "current";
}

export function canDescribeVerifiedCurrent(input: {
  verificationStatus: string;
  verifiedDate?: unknown;
  evidenceState: ProvenanceEvidenceState;
}): boolean {
  if (input.evidenceState !== "current") return false;
  if (!parseProvenanceDate(input.verifiedDate)) return false;
  return asTrimmed(input.verificationStatus) === "verified_current";
}

export function evidenceQualityMayBeAligned(state: ProvenanceEvidenceState): boolean {
  return state === "current";
}

export function buildTargetProvenance(input: {
  target: RecruitingTarget;
  verifications?: UrlVerification[] | null;
  sourceMode?: OperatorSourceMode | null;
  now?: Date;
}): TargetProvenance {
  const mode = input.sourceMode ?? "public_matcher";
  const family = (input.verifications ?? []).find((row) => row?.targetId === input.target.id);
  const familyConfirmed = Boolean(family?.verifiedAt);
  const retrieved =
    input.target.recheckAfter ||
    family?.verifiedAt ||
    "";
  const verified = family?.verifiedAt || input.target.recheckAfter || "";
  const evidenceState = provenanceEvidenceState({
    target: input.target,
    verifiedDate: verified,
    recheckAfter: input.target.recheckAfter,
    now: input.now,
  });
  const datedCurrent = canDescribeVerifiedCurrent({
    verificationStatus: input.target.verificationStatus,
    verifiedDate: verified,
    evidenceState,
  });
  const evidenceClass: ProvenanceEvidenceClass = familyConfirmed
    ? "family_confirmation"
    : isPublicMatcherMode(mode)
      ? "public_registry"
      : "stored_source_record";
  const registryLabel = datedCurrent
    ? sourceVerificationLabel(mode, input.target.verificationStatus)
    : evidenceState === "stale"
      ? sourceVerificationLabel(mode, "needs_recheck")
      : isPublicMatcherMode(mode)
        ? "Public registry verification date is not recorded — not verified current."
        : "Stored source record has no verification date — not verified current.";
  return {
    targetId: input.target.id,
    organizationName: input.target.organizationName,
    sourceProvider: isPublicMatcherMode(mode) ? "public_registry" : "stored_source_record",
    sourceUrl: asTrimmed(input.target.bestContactUrl) || null,
    retrievedDate: formatProvenanceDate(retrieved),
    verifiedDate: formatProvenanceDate(verified),
    applicableSeason: "Not recorded",
    staleRecheckDate: formatProvenanceDate(input.target.recheckAfter),
    evidenceClass,
    evidenceState,
    lastVerifiedDisplay: formatProvenanceDate(verified),
    sourceVerification: familyConfirmed
      ? "Family or athlete confirmed the public source page on this board."
      : registryLabel,
    familyConfirmed,
    supportingSources: [],
  };
}
