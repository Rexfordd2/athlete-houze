import type { FootballIdentityProfile } from "../identity/types";
import type { ProgramFootballObservation } from "../observations/types";
import type { FitMapEvalV2FactorId } from "./config";
import type { FitMapHardConstraint } from "@/lib/fitmap/engine/types";

export type FootballFitStatus =
  | "scored"
  | "insufficient_evidence"
  | "blocked_by_constraint";

export type FootballFitFactorStatus = "scored" | "na" | "insufficient_evidence";

export type FootballFitPair = {
  taxonomyKey: string;
  label: string;
  athleteRating: number;
  programUsage: number;
  similarity: number;
};

export type FootballFitFactorResult = {
  id: FitMapEvalV2FactorId;
  weight: number;
  status: FootballFitFactorStatus;
  coverage: number | null;
  score: number | null;
  explanation: string;
  pairs: FootballFitPair[];
  missingEvidence: string[];
  nextVerificationActions: string[];
};

export type EvaluateFootballFitV2Input = {
  athlete: FootballIdentityProfile;
  observations: ProgramFootballObservation[];
  hardConstraints?: FitMapHardConstraint[];
  programDivision?: string | null;
  programState?: string | null;
  programConference?: string | null;
  organizationName?: string | null;
  targetId?: string | null;
  positionOpportunity?: {
    status: string;
    explanation?: string;
    eligible?: boolean;
  } | null;
  staffContinuity?: {
    status: "stable" | "changed" | "unknown";
    explanation?: string;
    eligible?: boolean;
  } | null;
  now?: Date;
};

export type FootballFitV2Result = {
  contractVersion: "fitmap-eval-v2";
  targetId: string | null;
  organizationName: string | null;
  footballFit: FootballFitStatus;
  fitScore: number | null;
  evidenceCoverage: number;
  confidence: "high" | "medium" | "low" | "none";
  factors: FootballFitFactorResult[];
  missingEvidence: string[];
  nextVerificationActions: string[];
  explanations: string[];
  constraintMessage: string | null;
};
