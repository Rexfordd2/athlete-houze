import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";
import { getFootballTaxonomyConcept, isFootballTaxonomyKey } from "../taxonomy-v1";
import { normalizeFootballObservationTag, programUsageLabel } from "./normalize";
import {
  isEligibleProgramEvidence,
  type ProgramFootballObservation,
  type PublicProgramFootballObservation,
  type UpsertProgramFootballObservationInput,
} from "./types";
import type { FitMapEvidenceClass } from "@/lib/fitmap/engine/types";

export class ProgramFootballObservationValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProgramFootballObservationValidationError";
  }
}

export function resolveObservationTaxonomyKey(raw: string): string {
  const normalized = normalizeFootballObservationTag(raw);
  if (!normalized || !isFootballTaxonomyKey(normalized)) {
    throw new ProgramFootballObservationValidationError(
      `Cannot automatically normalize ambiguous football tag "${raw}".`,
    );
  }
  return normalized;
}

export function parseProgramUsageRating(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 5) {
    throw new ProgramFootballObservationValidationError(
      "Program usage rating must be null or an integer 0–5.",
    );
  }
  return value;
}

export function buildProgramObservation(
  input: UpsertProgramFootballObservationInput,
  now = new Date(),
): ProgramFootballObservation {
  const taxonomyKey = isFootballTaxonomyKey(input.taxonomyKey)
    ? input.taxonomyKey
    : resolveObservationTaxonomyKey(input.taxonomyKey);
  const concept = getFootballTaxonomyConcept(taxonomyKey);
  const programProfileId = input.programProfileId?.trim() || null;
  const organizationId = input.organizationId?.trim() || null;
  if (!programProfileId && !organizationId) {
    throw new ProgramFootballObservationValidationError(
      "Program observations require a program profile or organization id.",
    );
  }
  const sourceUrl =
    input.sourceUrl && isSafeHttpUrl(input.sourceUrl) ? input.sourceUrl : null;
  return {
    programKey: input.programKey?.trim() || organizationId || programProfileId || taxonomyKey,
    organizationId,
    programProfileId,
    season: input.season?.trim() || null,
    phaseCategory: concept?.phaseCategory ?? taxonomyKey.split(".")[0] ?? "unknown",
    taxonomyKey,
    usageRating: parseProgramUsageRating(input.usageRating),
    evidenceClass: input.evidenceClass,
    confidence: input.confidence ?? "none",
    sourceIds: [...new Set(input.sourceIds ?? [])],
    sourceTitle: input.sourceTitle?.trim() || null,
    sourceUrl,
    lastVerifiedAt: input.lastVerifiedAt ?? null,
    updatedAt: now.toISOString(),
  };
}

export function toPublicProgramObservation(
  row: ProgramFootballObservation,
  now = new Date(),
): PublicProgramFootballObservation {
  const concept = getFootballTaxonomyConcept(row.taxonomyKey);
  return {
    concept: concept?.label ?? row.taxonomyKey,
    usage: programUsageLabel(row.usageRating),
    usageRating: row.usageRating,
    evidenceClass: row.evidenceClass,
    season: row.season,
    source: row.sourceTitle || row.sourceUrl,
    lastVerifiedAt: row.lastVerifiedAt,
    confidence: row.confidence,
    eligibleForScoring: isEligibleProgramEvidence(row.evidenceClass, row.lastVerifiedAt, now),
  };
}

export function keepEvidenceClass(value: FitMapEvidenceClass): FitMapEvidenceClass {
  return value;
}
