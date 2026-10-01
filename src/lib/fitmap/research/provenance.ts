import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";
import type { FitMapConfidence } from "../engine/types";
import { FITMAP_CONFIDENCE } from "../engine/types";
import {
  FITMAP_RESEARCH_EVIDENCE_CLASSES,
  type FitMapResearchEvidenceClass,
  type FitMapResearchProviderId,
  type FitMapResearchSourceInput,
} from "./types";

export class FitMapResearchValidationError extends Error {
  readonly code = "VALIDATION" as const;
  constructor(message: string) {
    super(message);
    this.name = "FitMapResearchValidationError";
  }
}

export function assertSafeResearchUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) {
    throw new FitMapResearchValidationError("Source URL is required.");
  }
  if (!isSafeHttpUrl(trimmed)) {
    throw new FitMapResearchValidationError("Source URL must be a safe http(s) URL.");
  }
  return trimmed;
}

export function researchSourceIdempotencyKey(input: {
  provider: FitMapResearchProviderId;
  sourceUrl: string;
  dataYear?: string | null;
  programProfileId?: string | null;
}): string {
  return [
    input.provider,
    input.sourceUrl.trim().toLowerCase(),
    (input.dataYear ?? "").trim(),
    input.programProfileId ?? "none",
  ].join("|");
}

export function validateResearchSource(
  input: FitMapResearchSourceInput,
): FitMapResearchSourceInput {
  const sourceUrl = assertSafeResearchUrl(input.sourceUrl);
  const sourceTitle = input.sourceTitle.trim();
  if (!sourceTitle) {
    throw new FitMapResearchValidationError("Source title is required.");
  }
  if (!input.retrievedAt.trim()) {
    throw new FitMapResearchValidationError("Retrieved/verified date is required.");
  }
  if (!input.dataYear?.trim() && !input.applicableSeason?.trim()) {
    throw new FitMapResearchValidationError(
      "Applicable season or data year is required.",
    );
  }
  if (!input.staleAt?.trim() && !input.recheckAfter?.trim()) {
    throw new FitMapResearchValidationError(
      "Stale or recheck date is required.",
    );
  }
  requireReviewer(input.reviewerLabel);
  if (
    !(FITMAP_RESEARCH_EVIDENCE_CLASSES as readonly string[]).includes(input.evidenceClass)
  ) {
    throw new FitMapResearchValidationError("Unknown evidence class.");
  }
  if (!(FITMAP_CONFIDENCE as readonly string[]).includes(input.confidence)) {
    throw new FitMapResearchValidationError("Unknown confidence.");
  }
  return {
    ...input,
    sourceUrl,
    sourceTitle,
    reviewerLabel: input.reviewerLabel?.trim() || null,
    dataYear: input.dataYear?.trim() || null,
    applicableSeason: input.applicableSeason?.trim() || null,
    staleAt: input.staleAt?.trim() || null,
    recheckAfter: input.recheckAfter?.trim() || null,
  };
}

export function sourceIsStale(
  source: { staleAt?: string | null; recheckAfter?: string | null },
  now = new Date(),
): boolean {
  const stamps = [source.staleAt, source.recheckAfter]
    .map((value) => (value ? new Date(value) : null))
    .filter((value): value is Date => value instanceof Date && !Number.isNaN(value.getTime()));
  return stamps.some((stamp) => stamp.getTime() <= now.getTime());
}

export function valuesConflict(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) !== JSON.stringify(right);
}

export function requireReviewer(label: string | null | undefined): string {
  const trimmed = label?.trim() ?? "";
  if (!trimmed) {
    throw new FitMapResearchValidationError("Reviewer is required for stored facts.");
  }
  return trimmed;
}

export type { FitMapConfidence, FitMapResearchEvidenceClass };
