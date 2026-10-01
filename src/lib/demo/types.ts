import type {
  DemoSessionRow,
  DemoWalkthroughStepRow,
  DemoReadinessCheckRow,
  DemoFeedbackNoteRow,
} from "@/db/schema/demo";

export type DemoAudience = DemoSessionRow["audience"];
export type DemoSessionStatus = DemoSessionRow["status"];
export type DemoWalkthroughStepStatus = DemoWalkthroughStepRow["status"];
export type DemoReadinessCheckCategory = DemoReadinessCheckRow["category"];
export type DemoReadinessCheckStatus = DemoReadinessCheckRow["status"];
export type DemoFeedbackSentiment = DemoFeedbackNoteRow["sentiment"];

export const DEFAULT_DEMO_SESSION_KEY = "founder-demo-main";
export const DEFAULT_DEMO_SESSION_TITLE = "Athlete Houze Founder Demo";
export const RESET_DEMO_CONFIRMATION = "RESET_DEMO_DATA";

export interface DemoRouteStep {
  stepKey: string;
  stepOrder: number;
  title: string;
  routePath: string;
  audiencePitch: Record<DemoAudience, string>;
  operatorNotes: string;
  expectedState: Record<string, unknown>;
}

export interface SafeDemoSession {
  id: string;
  sessionKey: string;
  title: string;
  audience: DemoAudience;
  status: DemoSessionStatus;
  demoAthleteId: string | null;
  activeStepKey: string | null;
  readinessScore: number;
  readinessBreakdown: Record<string, unknown>;
}

export interface SafeDemoWalkthroughStep {
  id: string;
  stepKey: string;
  stepOrder: number;
  title: string;
  routePath: string;
  audiencePitch: string | null;
  operatorNotes: string | null;
  expectedState: Record<string, unknown>;
  status: DemoWalkthroughStepStatus;
}

export interface SafeDemoReadinessCheck {
  checkKey: string;
  category: DemoReadinessCheckCategory;
  title: string;
  status: DemoReadinessCheckStatus;
  details: string | null;
  routePath: string | null;
}

export interface SafeDemoFeedbackNote {
  id: string;
  audience: DemoAudience;
  sentiment: DemoFeedbackSentiment;
  note: string;
  followUpNeeded: boolean;
  createdAt: string;
}

export interface DemoAthleteSummary {
  athleteId: string;
  displayName: string | null;
  slug: string | null;
  gradYear: number | null;
  hasGraph: boolean;
  hasPlan: boolean;
  hasActions: boolean;
}

export interface DemoAutopilotState {
  hasOrchestration: boolean;
  hasWeeklyReview: boolean;
  notificationDraftCount: number;
  actionCount: number;
  planCount: number;
}

export interface DemoPassportState {
  exists: boolean;
  status: string | null;
  readinessScore: number | null;
  proofCardCount: number;
  hasPublishedShareLink: boolean;
  shareToken: string | null;
}

export interface DemoPilotProofState {
  hasData: boolean;
  cohortName: string | null;
  wedgeStage: string | null;
}

export interface DemoGtmProofState {
  hasData: boolean;
  interviewsCount: number;
  pipelineStage: string | null;
}

export interface DemoPublicShareState {
  hasPublishedLink: boolean;
  sharePath: string | null;
  isPublicSafe: boolean;
}

export interface DemoScriptSection {
  headline: string;
  opening: string;
  keyPoints: string[];
  closing: string;
}

export interface DemoDashboard {
  session: SafeDemoSession | null;
  readinessScore: number;
  readinessChecks: SafeDemoReadinessCheck[];
  walkthroughSteps: SafeDemoWalkthroughStep[];
  routeMap: DemoRouteStep[];
  demoAthleteSummary: DemoAthleteSummary | null;
  autopilotState: DemoAutopilotState;
  passportState: DemoPassportState;
  pilotProofState: DemoPilotProofState;
  gtmProofState: DemoGtmProofState;
  publicShareState: DemoPublicShareState;
  feedbackNotes: SafeDemoFeedbackNote[];
  missingItems: string[];
  founderTalkTrack: DemoScriptSection;
}

export interface CreateDemoSessionInput {
  sessionKey?: string;
  title?: string;
  audience?: DemoAudience;
  demoAthleteId?: string;
}

export interface CreateDemoSessionResult {
  sessionId: string;
  sessionKey: string;
  created: boolean;
  updated: boolean;
}

export interface SeedDemoWalkthroughResult {
  sessionId: string;
  stepCount: number;
  created: number;
  updated: number;
}

export interface RunDemoReadinessChecksResult {
  checks: SafeDemoReadinessCheck[];
  overallReadinessScore: number;
  blockingFailures: string[];
  warnings: string[];
  nextFixes: string[];
}

export interface ResetDemoDataResult {
  reset: boolean;
  archivedSessionCount: number;
  reseeded: {
    pilotProof: boolean;
    gtmProof: boolean;
    walkthrough: boolean;
    readinessChecks: boolean;
  };
}

export interface RecordDemoFeedbackInput {
  sessionKey?: string;
  audience?: DemoAudience;
  sentiment?: DemoFeedbackSentiment;
  note: string;
  followUpNeeded?: boolean;
}

export interface RecordDemoFeedbackResult {
  noteId: string;
  created: boolean;
  feedback: SafeDemoFeedbackNote;
}

export class DemoFeedbackRejectedError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "DemoFeedbackRejectedError";
  }
}

export class DemoSessionRequiredError extends Error {
  constructor(sessionKey: string) {
    super(`Demo session required: ${sessionKey}`);
    this.name = "DemoSessionRequiredError";
  }
}

export interface PrepareDemoResult {
  sessionId: string;
  sessionKey: string;
  walkthroughSeeded: boolean;
  pilotProofSeeded: boolean;
  gtmProofSeeded: boolean;
  readinessChecksRun: boolean;
  readinessScore: number;
}

export interface ComputeDemoReadinessResult {
  score: number;
  breakdown: Record<string, number>;
}

export class InvalidResetConfirmationError extends Error {
  constructor() {
    super("Reset requires confirm === RESET_DEMO_DATA");
    this.name = "InvalidResetConfirmationError";
  }
}

export class BlankDemoFeedbackError extends Error {
  constructor() {
    super("Feedback note cannot be blank");
    this.name = "BlankDemoFeedbackError";
  }
}

export class DemoSessionNotFoundError extends Error {
  constructor(key: string) {
    super(`Demo session not found: ${key}`);
    this.name = "DemoSessionNotFoundError";
  }
}

import { containsBannedClaim } from "@/lib/athlete-houze/safety";

const GUARANTEE_PATTERNS = [
  /guaranteed?\s+(scholarship|nil|deal|follower|money|offer|recruiting\s+result|sponsor)/i,
  /will\s+(get|earn|receive)\s+(a\s+)?(scholarship|nil|deal|followers?|money|offer|recruited)/i,
  /100%\s+(scholarship|nil|deal|success|followers?)/i,
  /ncaa\s+approved/i,
  /compliance\s+guaranteed/i,
  /injury\s+proof/i,
  /prevents?\s+injury/i,
];

export function hasUnsafeGuaranteeLanguage(text: string): boolean {
  if (containsBannedClaim(text)) return true;
  return GUARANTEE_PATTERNS.some((pattern) => pattern.test(text));
}

export function containsUnsafePii(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "string") {
    if (/@[\w.-]+\.\w{2,}/.test(value)) return true;
    if (/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/.test(value)) return true;
    if (/postgres(ql)?:\/\//i.test(value)) return true;
    if (/sk-[a-zA-Z0-9]{10,}/.test(value)) return true;
    return false;
  }
  if (Array.isArray(value)) {
    return value.some(containsUnsafePii);
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).some(
      ([key, v]) =>
        !["displayName", "organizationName", "title", "headline"].includes(key) &&
        containsUnsafePii(v),
    );
  }
  return false;
}
