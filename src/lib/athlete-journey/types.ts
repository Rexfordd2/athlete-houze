import type {
  AthleteDataVisibility,
  AthleteGraphDomain,
} from "@/db/schema/athlete-graph";
import type { GraphAudience } from "@/lib/athlete-graph/visibility";

export type JourneyPosture = "floor" | "gap" | "edge";

export type JourneyDecisionConfidence =
  | "high"
  | "medium"
  | "low"
  | "insufficient_data";

export type JourneyActionOwner =
  | "athlete"
  | "guardian"
  | "coach"
  | "trainer"
  | "operator"
  | "support_team";

export type RecruitingEffectKey =
  | "none"
  | "proof_action"
  | "enrichment_ask"
  | "target_review"
  | "message_review"
  | "follow_up_plan"
  | "workload_guidance"
  | "academic_support"
  | "passport_evidence_candidate"
  | "coach_verify"
  | "barrier_investigate"
  | "identity_narrative";

export type JourneyRuleId =
  | "verified_speed_improvement_passport_candidate"
  | "missing_full_game_film_recruiting_action"
  | "recovery_decline_workload_not_commitment"
  | "academic_risk_family_support"
  | "coach_verification_updates_passport_evidence"
  | "outreach_no_reply_target_message_review"
  | "barrier_before_commitment_interpretation"
  | "insufficient_trend_no_effect"
  | "strategy_lab_edge_active";

export interface JourneyEvidenceRef {
  entityType: string;
  entityId: string;
}

export interface JourneyRecruitingEffect {
  effectKey: RecruitingEffectKey;
  description: string;
  mutatesBoardPackage: false;
  mayEnqueueProgressiveAsk: boolean;
  mayBindAutopilotAction: boolean;
  mayProposePassportPromotion: boolean;
  /** Hard ban: recovery/workload never creates commitment evidence. */
  touchesCommitment: false | true;
}

export interface JourneyCrossSystemDecision {
  decisionId: string;
  ruleId: JourneyRuleId;
  domain: AthleteGraphDomain;
  secondaryDomains?: AthleteGraphDomain[];
  posture: JourneyPosture;
  whatChanged: string;
  evidence: {
    kind: string;
    refs: JourneyEvidenceRef[];
    summary: string;
  };
  confidence: JourneyDecisionConfidence;
  whyItMatters: string;
  recruitingEffect: JourneyRecruitingEffect;
  recommendedAction: string;
  actionOwner: JourneyActionOwner;
  reviewDate: string;
  visibility: AthleteDataVisibility;
  /** UI copy helpers */
  thisChangedBecause: string;
  thisAffectsRecruitingBoardBy: string;
  yourNextActionIs: string;
}

export interface JourneyObservationSignal {
  id: string;
  athleteId: string;
  domain: AthleteGraphDomain;
  attributeKey?: string | null;
  visibility: AthleteDataVisibility;
  source: string;
  valueNumber?: number | null;
  valueText?: string | null;
  valueOrdinal?: number | null;
  valueBoolean?: boolean | null;
  observedAt: string;
  interpretation?: string | null;
  recommendedAction?: string | null;
  actionOwner?: string | null;
  reviewAt?: string | null;
  confidenceScore?: number | null;
  evidenceId?: string | null;
}

export interface JourneyBarrierSignal {
  id: string;
  athleteId: string;
  domain: AthleteGraphDomain;
  title: string;
  description?: string | null;
  status: "open" | "mitigating" | "resolved" | "accepted" | "archived";
  visibility: AthleteDataVisibility;
  notCommitmentEvidence: true;
}

export interface JourneyTrendSignal {
  id: string;
  athleteId: string;
  domain: AthleteGraphDomain;
  attributeKey?: string | null;
  visibility: AthleteDataVisibility;
  direction: "up" | "flat" | "down" | "insufficient_data";
  scoreDelta?: number | null;
  sampleCount: number;
  window?: string | null;
}

export interface JourneyEvidenceSignal {
  id: string;
  athleteId: string;
  domain?: AthleteGraphDomain | null;
  visibility: AthleteDataVisibility;
  kind: string;
  title: string;
  summary?: string | null;
  approvalStatus: "draft" | "needs_review" | "approved" | "rejected";
  archivedAt?: string | null;
  confidenceScore?: number | null;
  metadata?: Record<string, unknown>;
}

export type FilmStatusSignal =
  | "no_film"
  | "raw_clips"
  | "highlight"
  | "full_game"
  | null
  | undefined;

export interface JourneyBoardSignals {
  missingFilm?: boolean;
  highProofFilm?: boolean;
  proofGapNextAction?: boolean;
  contactedManuallyCount?: number;
  positiveReplyCount?: number;
  desiredLevels?: string[];
  sharePromotionRequested?: boolean;
  coachVerificationNeeded?: boolean;
  interpretingCommitment?: boolean;
  schoolSelectedForOutreach?: boolean;
}

export type LabExperimentStatus =
  | "planned"
  | "in_progress"
  | "completed"
  | "abandoned"
  | "archived";

export type LabClaimLevel = "emerging" | "consistent" | "verified";

export interface StrategyLabExperiment {
  experimentId: string;
  athleteId: string;
  status: LabExperimentStatus;
  dominantStrength: {
    label: string;
    domain: AthleteGraphDomain;
    attributeKeys?: string[];
    whyDominant: string;
    claimLevel: LabClaimLevel;
  };
  competitiveContext: {
    position: string;
    currentLevel: string;
    footballType?: string;
    schemeOrRoleNote?: string;
    opponentOrSituationalNote?: string;
    seasonPhase?: string;
  };
  variationTested: {
    catalogKey?: string;
    summary: string;
    domainFocus: AthleteGraphDomain;
    trainingOrGame: "training" | "walkthrough" | "game" | "film_only";
    constraints: string[];
  };
  athleteReasoning: string;
  result: {
    outcome: "improved" | "unchanged" | "regressed" | "inconclusive" | "not_run";
    summary: string;
    observedAt?: string;
  };
  evidence: {
    kind: string;
    refs: JourneyEvidenceRef[];
    summary: string;
    passportEligible: boolean;
  };
  lesson: string;
  nextExperiment: {
    summary: string;
    plannedVariationCatalogKey?: string;
    actionOwner: JourneyActionOwner;
    reviewDate: string;
    blockedByFloorOrGap?: boolean;
    recommendedAction: string;
  } | null;
  confidence: JourneyDecisionConfidence;
  visibility: AthleteDataVisibility;
  actionOwner: JourneyActionOwner;
  reviewDate: string;
  linkedDomains: AthleteGraphDomain[];
  recruitingEffect: {
    effectKey: RecruitingEffectKey;
    description: string;
  };
  createdAt: string;
  updatedAt: string;
  /** Backing Graph evidence id when persisted */
  evidenceId?: string;
}

export interface JourneyDomainState {
  domain: AthleteGraphDomain;
  label: string;
  hasData: boolean;
  onboardingHint: string;
  postureHint: JourneyPosture | "unknown";
  summary: string;
}

export interface JourneyOverview {
  athleteId: string;
  audience: GraphAudience;
  posture: JourneyPosture | "onboarding";
  strengths: Array<{ domain: AthleteGraphDomain; label: string; summary: string }>;
  primaryLimitingFactor: {
    domain: AthleteGraphDomain;
    label: string;
    summary: string;
  } | null;
  meaningfulTrendChanges: Array<{
    domain: AthleteGraphDomain;
    label: string;
    direction: string;
    summary: string;
  }>;
  barriers: Array<{
    id: string;
    domain: AthleteGraphDomain;
    title: string;
    visibility: AthleteDataVisibility;
    notCommitmentEvidence: true;
  }>;
  activeExperiment: StrategyLabExperiment | null;
  supportNeeded: Array<{ owner: JourneyActionOwner; summary: string }>;
  recruitingLinkedActions: JourneyCrossSystemDecision[];
  evidence: Array<{
    id: string;
    title: string;
    summary: string;
    visibility: AthleteDataVisibility;
    approvalStatus: string;
    passportShareSafe: boolean;
  }>;
  nextReview: string | null;
  domainStates: JourneyDomainState[];
  decisions: JourneyCrossSystemDecision[];
  primaryDecision: JourneyCrossSystemDecision | null;
  edgeAllowed: boolean;
  floorClear: boolean;
  explanations: {
    thisChangedBecause: string;
    thisAffectsRecruitingBoardBy: string;
    yourNextActionIs: string;
  };
}

export interface JourneyDecideInput {
  athleteId: string;
  audience?: GraphAudience;
  observations?: JourneyObservationSignal[];
  barriers?: JourneyBarrierSignal[];
  trends?: JourneyTrendSignal[];
  evidence?: JourneyEvidenceSignal[];
  board?: JourneyBoardSignals;
  filmStatus?: FilmStatusSignal;
  gpaBandRisk?: boolean;
  transcriptPending?: boolean;
  isYouth?: boolean;
  labExperiments?: StrategyLabExperiment[];
  now?: Date;
}
