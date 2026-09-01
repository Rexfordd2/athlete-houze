import type {
  FitMapConfidence,
  FitMapDimension,
  FitMapFactorResult,
  FitMapFactorStatus,
} from "./types";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

export function asTrimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

export function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

export function toIsoDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const raw = asTrimmed(value);
  if (!raw) return "";
  if (ISO_DATE.test(raw)) return raw.slice(0, 10);
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

export function latestVerifiedDate(dates: Array<string | null | undefined>): string {
  const iso = dates.map((date) => toIsoDate(date)).filter(Boolean);
  if (iso.length === 0) return "";
  return iso.sort().at(-1) ?? "";
}

export function yearsBetween(from: string | null | undefined, now: Date): number | null {
  const iso = toIsoDate(from);
  if (!iso) return null;
  const start = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime())) return null;
  return (now.getTime() - start.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
}

export function isVerifiedStatus(status: string | null | undefined): boolean {
  const token = normalizeToken(status ?? "");
  return token === "verified" || token === "verified_current" || token === "verified_feedback";
}

export function intersectNormalized(left: string[], right: string[]): string[] {
  const rightSet = new Set(right.map(normalizeToken));
  return left.filter((item) => rightSet.has(normalizeToken(item)));
}

export function preferencesUsable(guardianApprovalState: string): boolean {
  return guardianApprovalState === "not_required" || guardianApprovalState === "approved";
}

export function unknownFactor(
  dimension: FitMapDimension,
  input: {
    explanation: string;
    athletePreferenceUsed: string;
    sourceIds?: string[];
    lastVerifiedDate?: string;
    missingInformation: string[];
    nextVerificationAction: string;
  },
): FitMapFactorResult {
  return {
    dimension,
    status: "unknown",
    confidence: "none",
    explanation: input.explanation,
    athletePreferenceUsed: input.athletePreferenceUsed,
    sourceIds: uniqueStrings(input.sourceIds ?? []),
    lastVerifiedDate: input.lastVerifiedDate ?? "",
    missingInformation: uniqueStrings(input.missingInformation),
    nextVerificationAction: input.nextVerificationAction,
  };
}

export function factorResult(
  dimension: FitMapDimension,
  status: FitMapFactorStatus,
  input: {
    explanation: string;
    athletePreferenceUsed: string;
    sourceIds?: string[];
    lastVerifiedDate?: string;
    confidence?: FitMapConfidence;
    missingInformation?: string[];
    nextVerificationAction: string;
  },
): FitMapFactorResult {
  if (status === "unknown") {
    return unknownFactor(dimension, {
      explanation: input.explanation,
      athletePreferenceUsed: input.athletePreferenceUsed,
      sourceIds: input.sourceIds,
      lastVerifiedDate: input.lastVerifiedDate,
      missingInformation: input.missingInformation ?? ["Not enough verified information."],
      nextVerificationAction: input.nextVerificationAction,
    });
  }
  return {
    dimension,
    status,
    confidence: input.confidence ?? (status === "aligned" ? "medium" : "low"),
    explanation: input.explanation,
    athletePreferenceUsed: input.athletePreferenceUsed,
    sourceIds: uniqueStrings(input.sourceIds ?? []),
    lastVerifiedDate: input.lastVerifiedDate ?? "",
    missingInformation: uniqueStrings(input.missingInformation ?? []),
    nextVerificationAction: input.nextVerificationAction,
  };
}

export function blockedByGuardian(dimension: FitMapDimension): FitMapFactorResult {
  return unknownFactor(dimension, {
    explanation:
      "Guardian approval is required before these FitMap preferences can be used. Missing approval stays unknown — it is not treated as a fit.",
    athletePreferenceUsed: "Guardian approval pending or declined",
    missingInformation: ["Guardian approval for FitMap preferences"],
    nextVerificationAction: "Ask a parent or guardian to review and approve these preferences.",
  });
}
