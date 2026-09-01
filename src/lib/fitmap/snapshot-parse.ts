import {
  FITMAP_DIMENSIONS,
  FITMAP_EVAL_CONTRACT_VERSION,
  isFitMapFactorStatus,
  type FitMapConfidence,
  type FitMapDimension,
  type FitMapEvaluationSnapshot,
  type FitMapFactorResult,
} from "./engine/types";
import { FITMAP_CONFIDENCE } from "./engine/types";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function isDimension(value: unknown): value is FitMapDimension {
  return typeof value === "string" && (FITMAP_DIMENSIONS as readonly string[]).includes(value);
}

function isConfidence(value: unknown): value is FitMapConfidence {
  return typeof value === "string" && (FITMAP_CONFIDENCE as readonly string[]).includes(value);
}

export function parseFitMapFactor(value: unknown): FitMapFactorResult | null {
  const row = asRecord(value);
  if (!row || !isDimension(row.dimension) || !isFitMapFactorStatus(row.status)) {
    return null;
  }
  const confidence = isConfidence(row.confidence)
    ? row.confidence
    : row.status === "unknown"
      ? "none"
      : "low";
  return {
    dimension: row.dimension,
    status: row.status,
    explanation: asString(row.explanation),
    athletePreferenceUsed: asString(row.athletePreferenceUsed),
    sourceIds: asStringList(row.sourceIds),
    lastVerifiedDate: asString(row.lastVerifiedDate),
    confidence,
    missingInformation: asStringList(row.missingInformation),
    nextVerificationAction: asString(row.nextVerificationAction),
  };
}

export function evaluationToFactorsJson(
  evaluation: FitMapEvaluationSnapshot,
): Record<string, unknown> {
  return {
    organizationName: evaluation.organizationName,
    factors: evaluation.factors,
  };
}

export function parseStoredEvaluation(input: {
  contractVersion: string;
  generatedAt: string;
  staleAt: string;
  targetId: string | null;
  factorsJson: unknown;
}): FitMapEvaluationSnapshot | null {
  const payload = asRecord(input.factorsJson);
  if (!payload) return null;
  const rawFactors = Array.isArray(payload.factors) ? payload.factors : [];
  const factors = rawFactors
    .map(parseFitMapFactor)
    .filter((item): item is FitMapFactorResult => item !== null);
  if (factors.length === 0) return null;

  const organizationName =
    typeof payload.organizationName === "string" ? payload.organizationName : null;

  return {
    contractVersion: asString(input.contractVersion) || FITMAP_EVAL_CONTRACT_VERSION,
    generatedAt: input.generatedAt,
    staleAt: input.staleAt,
    targetId: input.targetId,
    organizationName,
    factors,
  };
}
