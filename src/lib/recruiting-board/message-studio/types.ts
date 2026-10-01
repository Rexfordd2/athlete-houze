/**
 * Recruiting Message Studio domain types.
 * Persistent athlete-owned message workspaces (copy-only, one school at a time).
 */

export const MESSAGE_STATUSES = [
  "not_started",
  "writing",
  "needs_athlete_review",
  "needs_parent_review",
  "ready_to_copy",
  "copied",
  "sent_manually",
  "follow_up_due",
  "response_received",
  "do_not_use",
] as const;

export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const MESSAGE_STATUS_LABELS: Record<MessageStatus, string> = {
  not_started: "Not started",
  writing: "Writing",
  needs_athlete_review: "Needs athlete review",
  needs_parent_review: "Needs parent review",
  ready_to_copy: "Ready to copy",
  copied: "Copied",
  sent_manually: "Sent manually",
  follow_up_due: "Follow-up due",
  response_received: "Response received",
  do_not_use: "Do not use",
};

export const MESSAGE_CHANGE_SOURCES = [
  "engine_starter",
  "athlete_edit",
  "ai_generated",
  "ai_rewrite",
  "ai_shortened",
  "ai_tone_change",
  "restored_version",
  "parent_edit",
] as const;

export type MessageChangeSource = (typeof MESSAGE_CHANGE_SOURCES)[number];

export const MESSAGE_DESTINATION_TYPES = [
  "none",
  "verified_recruiting_contact",
  "verified_questionnaire",
  "approved_staff_directory",
  "official_program_page",
  "practice_only",
] as const;

export type MessageDestinationType = (typeof MESSAGE_DESTINATION_TYPES)[number];

export const MESSAGE_OUTCOMES = [
  "copied",
  "sent_manually",
  "questionnaire_completed",
  "follow_up_planned",
  "response_received",
  "coach_requested_more_info",
  "no_response",
  "do_not_contact",
  "wrong_contact_path",
] as const;

export type MessageOutcome = (typeof MESSAGE_OUTCOMES)[number];

export const AI_ASSIST_OPERATIONS = [
  "help_start",
  "improve",
  "more_personal",
  "shorter",
  "more_confident",
  "more_natural",
  "parent_friendly",
  "improve_subject",
  "strengthen_fit",
  "add_verified_links",
  "check_missing",
  "check_risky_claims",
  "explain_school_fit",
  "explain_athlete_fit",
  "recruiter_proof",
  "easier_scan",
  "strengthen_cta",
  "prepare_follow_up",
  "prepare_update",
  "recruiter_scan",
  "sound_like_me",
] as const;

export type AiAssistOperation = (typeof AI_ASSIST_OPERATIONS)[number];

export const PARENT_REVIEW_STATUSES = [
  "not_required",
  "pending",
  "approved",
  "changes_requested",
] as const;

export type ParentReviewStatus = (typeof PARENT_REVIEW_STATUSES)[number];

export const COMPOSER_SECTION_KEYS = [
  "subject",
  "greeting",
  "opening",
  "athleteIntroduction",
  "whyProgramFits",
  "athleticProof",
  "academicProof",
  "filmProfileLinks",
  "clearRequest",
  "closing",
  "signature",
] as const;

export type ComposerSectionKey = (typeof COMPOSER_SECTION_KEYS)[number];

export type ComposerSections = Partial<Record<ComposerSectionKey, string>>;

export const MESSAGE_REVIEW_CHECKLIST = [
  {
    id: "verified_official_path",
    label: "I verified the official school/contact path.",
  },
  {
    id: "recipient_correct",
    label: "The program and recipient information are correct.",
  },
  {
    id: "facts_true",
    label: "Every athletic and academic fact is true.",
  },
  {
    id: "links_work",
    label: "My film and profile links work.",
  },
  {
    id: "explains_fit",
    label: "This message explains why the school fits me.",
  },
  {
    id: "no_guarantees",
    label: "I removed guarantees and exaggerated claims.",
  },
  {
    id: "own_voice",
    label: "I read the final message in my own voice.",
  },
  {
    id: "manual_send",
    label: "I understand Athlete Houze will not send it for me.",
  },
] as const;

export type MessageReviewCheckId = (typeof MESSAGE_REVIEW_CHECKLIST)[number]["id"];

export type MessageReviewChecklistState = Record<MessageReviewCheckId, boolean>;

export interface RecruitingMessageRecord {
  id: string;
  athleteId: string;
  recruitingSessionId: string;
  targetId: string;
  sourceOutreachDraftId: string | null;
  organizationId: string | null;
  organizationName: string;
  subject: string;
  body: string;
  greeting: string;
  closing: string;
  status: MessageStatus;
  destinationType: MessageDestinationType;
  destinationReference: string | null;
  currentVersion: number;
  versionToken: string;
  checklist: MessageReviewChecklistState;
  composerSections: ComposerSections;
  outcomeNotes: string;
  createdAt: string;
  updatedAt: string;
  lastEditedByUserId: string | null;
  copiedAt: string | null;
  manuallySentAt: string | null;
  followUpDueAt: string | null;
  parentReviewRequired: boolean;
  parentReviewStatus: ParentReviewStatus;
  athleteApprovedAt: string | null;
  archivedAt: string | null;
  isPracticeDraft: boolean;
}

export interface RecruitingMessageVersionRecord {
  id: string;
  messageId: string;
  versionNumber: number;
  subject: string;
  body: string;
  greeting: string;
  closing: string;
  changeSource: MessageChangeSource;
  aiOperation: AiAssistOperation | null;
  createdByUserId: string | null;
  createdAt: string;
  safetyResult: Record<string, unknown>;
  athleteFactIds: string[];
  targetFactIds: string[];
  composerSections: ComposerSections;
  accepted: boolean;
  auditOnly: boolean;
}

export interface MessageAiAuditRecord {
  id: string;
  messageId: string;
  athleteId: string;
  sessionId: string;
  operation: string;
  provider: string;
  model: string | null;
  success: boolean;
  latencyMs: number | null;
  tokenUsage: Record<string, unknown>;
  safetyOutcome: string;
  idempotencyKey: string | null;
  createdAt: string;
  errorPublic: string | null;
}

export interface MessageQueueItem {
  targetId: string;
  organizationName: string;
  level: string;
  state: string | null;
  contactReadinessLabel: string;
  messageStatus: MessageStatus;
  messageStatusLabel: string;
  lastSavedAt: string | null;
  messageId: string | null;
  actionable: boolean;
  destinationType: MessageDestinationType;
  destinationUrl: string | null;
  isPracticeOnly: boolean;
  doNotUse: boolean;
  hasEngineDraft: boolean;
}

export interface AthleteMessageContext {
  displayName: string | null;
  position: string | null;
  secondaryPosition: string | null;
  sport: string | null;
  graduationYear: string | null;
  currentLevel: string | null;
  currentSchoolTeam: string | null;
  /** Preferred recruiting regions from intake — not actual residence. */
  gpaOrBand: string | null;
  state: string | null;
  actualLocation: string | null;
  statesRegions: string[];
  countryPreference: string | null;
  footballType: string | null;
  radiusMiles: number | null;
  urgency: string | null;
  desiredLevels: string[];
  verifiedMeasurables: string[];
  filmUrl: string | null;
  profileUrl: string | null;
  verifiedAccomplishments: string[];
  selectedStrengths: string[];
  athleteNotes: string | null;
  desiredLevel: string | null;
  schemePreferences: string | null;
  communicationVoice: string | null;
  factIds: string[];
  approvedPassportShareUrl: string | null;
  passportShareReviewRequired?: boolean;
  academicInterests: string | null;
  approvedEvidenceIds: string[];
}

export type EvidenceVerificationStatus =
  | "athlete_reported"
  | "imported"
  | "source_attested"
  | "independently_verified";

export interface ApprovedEvidenceItem {
  id: string;
  attributeKey: string;
  label: string;
  value: string;
  unit: string | null;
  observedAt: string | null;
  provenance: string;
  verificationStatus: EvidenceVerificationStatus;
  mayShareWithCoach: boolean;
  notes: string | null;
}

export interface ApprovedAthleteEvidence {
  items: ApprovedEvidenceItem[];
  identity: {
    displayName: string | null;
    sport: string | null;
    primaryPosition: string | null;
    graduationYear: string | null;
    actualLocation: string | null;
  };
  approvedPassportShareUrl: string | null;
  approvedPassportSharePath: string | null;
  /** True when a published Passport has no valid reviewed proof-card scope. */
  passportShareReviewRequired?: boolean;
  latestByKey?: Record<string, string | null>;
}

export interface TargetMessageContext {
  schoolName: string;
  readableLevel: string;
  location: string | null;
  officialFootballUrl: string | null;
  officialStaffDirectory: string | null;
  officialQuestionnaire: string | null;
  conference: string | null;
  verifiedFitExplanation: string | null;
  geographicFit: string | null;
  contactReadinessStatus: string;
  destinationType: MessageDestinationType;
  destinationUrl: string | null;
  actionable: boolean;
  pathwayType: string | null;
  riskWarning: string | null;
  missingProof: string | null;
  recheckAfter: string | null;
  factIds: string[];
}

export interface AiAssistSuggestion {
  revisedSubject: string;
  revisedBody: string;
  summaryOfChanges: string;
  verifiedFactsUsed: string[];
  missingFacts: string[];
  safetyWarnings: string[];
  claimsRemoved: string[];
  recommendedNextStep: string;
  confidenceScore: number;
  humanReviewRequired: boolean;
  fitReasoningUsed: string[];
  factsUsedReadable: string[];
  recruiterReadabilityScore: number;
  personalizationScore: number;
  evidenceScore: number;
  qualityOverallScore: number;
}

export const RECOMMENDED_WORD_MIN = 120;
export const RECOMMENDED_WORD_MAX = 220;
export const MAX_MESSAGE_INPUT_CHARS = 8_000;
export const MAX_CUSTOM_INSTRUCTION_CHARS = 500;
export const MAX_AI_OUTPUT_CHARS = 6_000;
export const AI_REQUEST_TIMEOUT_MS = 45_000;
/** Conservative free-allocation protection for Workers AI preview. */
export const AI_ASSISTS_PER_HOUR = 8;
export const AI_ASSISTS_PER_DAY = 20;
export const DEFAULT_FOLLOW_UP_DAYS = 7;

import {
  AI_APPLICATION_LIMIT_PUBLIC,
  AI_PREVIEW_ALLOCATION_PUBLIC,
  AI_PROVIDER_UNAVAILABLE_PUBLIC,
} from "@/lib/ai/quota-class";

/** Athlete-facing copy when live AI is unavailable — never show mock AI as live. */
export const AI_UNAVAILABLE_PUBLIC = AI_PROVIDER_UNAVAILABLE_PUBLIC;

/**
 * @deprecated Prefer AI_PREVIEW_ALLOCATION_PUBLIC or AI_APPLICATION_LIMIT_PUBLIC.
 * Kept for older callers; maps to Cloudflare preview-capacity copy.
 */
export const AI_QUOTA_EXHAUSTED_PUBLIC = AI_PREVIEW_ALLOCATION_PUBLIC;

export {
  AI_APPLICATION_LIMIT_PUBLIC,
  AI_PREVIEW_ALLOCATION_PUBLIC,
  AI_PROVIDER_UNAVAILABLE_PUBLIC,
};


export function isMessageStatus(value: string): value is MessageStatus {
  return (MESSAGE_STATUSES as readonly string[]).includes(value);
}

export function isAiAssistOperation(value: string): value is AiAssistOperation {
  return (AI_ASSIST_OPERATIONS as readonly string[]).includes(value);
}

export function isMessageOutcome(value: string): value is MessageOutcome {
  return (MESSAGE_OUTCOMES as readonly string[]).includes(value);
}

export function createEmptyReviewChecklist(): MessageReviewChecklistState {
  return {
    verified_official_path: false,
    recipient_correct: false,
    facts_true: false,
    links_work: false,
    explains_fit: false,
    no_guarantees: false,
    own_voice: false,
    manual_send: false,
  };
}

export function isReviewChecklistComplete(
  checks: MessageReviewChecklistState,
): boolean {
  return MESSAGE_REVIEW_CHECKLIST.every((item) => checks[item.id]);
}
