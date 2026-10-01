/**
 * Progressive athlete profiling — types only.
 * Deterministic enrichment requests; no AI ranking.
 */

export type ActorRole = "athlete" | "parent";

export type AgeBand =
  | "u14"
  | "hs_underclass"
  | "hs_upperclass"
  | "post_hs"
  | "adult"
  | "ambiguous";

export type FilmStatus =
  | "no-film"
  | "raw-clips"
  | "highlight-ready"
  | "full-game-ready";

export type ProgressiveModule =
  | "athletic_fit"
  | "academic_fit"
  | "geo_practical_fit"
  | "recruiting_proof"
  | "journey_context"
  | "guardian_participation"
  | "coach_verification";

export type CompletionGroupId =
  | "match_quality"
  | "contact_readiness"
  | "passport_readiness"
  | "academic_readiness"
  | "support_team_alignment"
  | "journey_understanding";

export type CompletionTone = "strong" | "building" | "gap";

export type EnrichmentPriority = "low" | "medium" | "high" | "urgent";

export type RequirementLevel = "optional" | "required_for_action" | "required";

export type DismissalPolicy =
  | "soft_dismiss"
  | "season_skip"
  | "action_blocked_ack"
  | "never_ask_attribute";

export type RepromptPolicy =
  | "r3d"
  | "r7d"
  | "r14d"
  | "r28d"
  | "on_trigger"
  | "on_barrier_open"
  | "before_share";

export type EnrichmentRequestStatus =
  | "requested"
  | "reminded"
  | "completed"
  | "dismissed"
  | "expired"
  | "cancelled"
  | "skipped";

export type GraphVisibility =
  | "athlete_private"
  | "athlete_and_guardian"
  | "support_team"
  | "coach_relevant"
  | "share_safe_passport"
  | "operator_only";

export type TriggerKey =
  | "missing_film"
  | "school_selected_for_outreach"
  | "missing_gpa_for_academic_fit"
  | "new_position"
  | "declining_consistency"
  | "suspected_barrier"
  | "minor_saving_or_sharing_profile"
  | "coach_verification_needed"
  | "intake_complete_idle"
  | "proof_gap_next_action"
  | "radius_unknown_national"
  | "guardian_invited_incomplete"
  | "passport_publish_incomplete";

export interface ProgressiveProfileExtras {
  actorRole?: ActorRole;
  filmStatus?: FilmStatus;
  gpaBand?: string | null;
  gpaSeasonSkipped?: boolean;
  primaryGoal?: string;
  heightIn?: number | null;
  weightLb?: number | null;
  positionCraftNote?: string;
  previousPosition?: string;
  trainingConsistency?: "low" | "building" | "consistent";
  previousTrainingConsistency?: "low" | "building" | "consistent";
  stayNearHome?: boolean;
  travelRadiusNoted?: boolean;
  barrierTags?: string[];
  openBarrierDomains?: string[];
  guardianPathAcknowledged?: boolean;
  familyReviewedBoard?: boolean;
  guardianInvitedAt?: string | null;
  guardianLinkStatus?: "none" | "invited" | "active";
  coachVerificationRequested?: boolean;
  coachVerificationCompleted?: boolean;
  supportKnown?: "unknown" | "parent-only" | "coach-only" | "both";
  exploringUnsure?: boolean;
  proofPackageReady?: boolean;
  lastProgressiveTouchAt?: string | null;
  /** Saved partial answers keyed by attribute */
  draftAnswers?: Record<string, string | number | boolean | null>;
  /** Snapshot of board intake for progressive decisions (not an engine rewrite). */
  intakeSnapshot?: ProgressiveIntakeSnapshot;
}

export interface StoredEnrichmentRequest {
  id: string;
  module: ProgressiveModule;
  attributeKey: string;
  triggerKey: TriggerKey;
  domain: string;
  visibility: GraphVisibility;
  reason: string;
  why: string;
  improves: CompletionGroupId[];
  whoCanSee: string;
  estimatedMinutes: number;
  requirement: RequirementLevel;
  dismissal: DismissalPolicy;
  reprompt: RepromptPolicy;
  priority: EnrichmentPriority;
  status: EnrichmentRequestStatus;
  createdAt: string;
  updatedAt: string;
  dueAt?: string | null;
  dismissedAt?: string | null;
  completedAt?: string | null;
  skipUntil?: string | null;
  schoolId?: string | null;
}

export interface ProgressiveProfileState {
  version: 1;
  profileKey: string;
  extras: ProgressiveProfileExtras;
  requests: Record<string, StoredEnrichmentRequest>;
  updatedAt: string;
}

export interface ProgressiveIntakeSnapshot {
  position: string;
  gradYear: string;
  currentLevel: string;
  desiredLevels: string[];
  statesRegions: string[];
  footballType?: string;
  radiusMiles?: number | null;
  academicGpaOptional?: string | null;
  filmLinkOptional?: string | null;
  profileLinkOptional?: string | null;
  urgency?: string;
  notes?: string | null;
  boardBuiltAt?: string | null;
}

export interface ProgressiveRuntimeContext {
  now: Date;
  intake: ProgressiveIntakeSnapshot;
  /** Board / session signals */
  hasShortlist?: boolean;
  missingFilmProof?: boolean;
  proofGapNextAction?: boolean;
  schoolSelectedForOutreach?: boolean;
  selectedSchoolId?: string | null;
  shareOrSaveAttempted?: boolean;
  passportBuilderOpen?: boolean;
  decliningConsistencyEvidence?: boolean;
  suspectedBarrier?: boolean;
  coachClaimsNeedVerification?: boolean;
  sharePromotionRequested?: boolean;
}

export interface EnrichmentRequestView extends StoredEnrichmentRequest {
  headline: string;
  isPrimary: boolean;
  blocksShare: boolean;
}

export interface CompletionGroupStatus {
  id: CompletionGroupId;
  label: string;
  tone: CompletionTone;
  summary: string;
}

export interface DecideProgressiveProfileResult {
  activeTriggers: TriggerKey[];
  requests: EnrichmentRequestView[];
  primaryRequest: EnrichmentRequestView | null;
  visibleModules: ProgressiveModule[];
  completionGroups: CompletionGroupStatus[];
  /** Always false — product never dumps every module form. */
  showsAllModulesAtOnce: false;
  shareBlockedForMinor: boolean;
  ageBand: AgeBand;
  isYouthAthlete: boolean;
  /** State after idempotent enqueue / revive — persist this. */
  nextState: ProgressiveProfileState;
}
