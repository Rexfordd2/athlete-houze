import type { FitMapConfidence, FitMapEvidenceClass } from "@/lib/fitmap/engine/types";
import type { FootballPhaseCategory } from "../taxonomy-v1";

export const PROGRAM_FOOTBALL_ELIGIBLE_EVIDENCE = [
  "declared",
  "observed",
  "verified_feedback",
] as const;

export type ProgramFootballObservation = {
  programKey: string;
  organizationId: string | null;
  programProfileId: string | null;
  season: string | null;
  phaseCategory: FootballPhaseCategory | string;
  taxonomyKey: string;
  usageRating: number | null;
  evidenceClass: FitMapEvidenceClass;
  confidence: FitMapConfidence;
  sourceIds: string[];
  sourceTitle: string | null;
  sourceUrl: string | null;
  lastVerifiedAt: string | null;
  updatedAt: string;
};

export type PublicProgramFootballObservation = {
  concept: string;
  usage: string;
  usageRating: number | null;
  evidenceClass: FitMapEvidenceClass;
  season: string | null;
  source: string | null;
  lastVerifiedAt: string | null;
  confidence: FitMapConfidence;
  eligibleForScoring: boolean;
};

export type UpsertProgramFootballObservationInput = {
  programKey?: string;
  organizationId?: string | null;
  programProfileId?: string | null;
  season?: string | null;
  taxonomyKey: string;
  usageRating: number | null;
  evidenceClass: FitMapEvidenceClass;
  confidence?: FitMapConfidence;
  sourceIds?: string[];
  sourceTitle?: string | null;
  sourceUrl?: string | null;
  lastVerifiedAt?: string | null;
};

export function isEligibleProgramEvidence(
  evidenceClass: string,
  lastVerifiedAt?: string | null,
  now = new Date(),
  staleDays = 30,
): boolean {
  if (!(PROGRAM_FOOTBALL_ELIGIBLE_EVIDENCE as readonly string[]).includes(evidenceClass)) {
    return false;
  }
  if (!lastVerifiedAt) return evidenceClass !== "inferred" && evidenceClass !== "unverified";
  const verified = Date.parse(lastVerifiedAt);
  if (Number.isNaN(verified)) return false;
  const ageDays = (now.getTime() - verified) / (24 * 60 * 60 * 1000);
  return ageDays <= staleDays;
}
