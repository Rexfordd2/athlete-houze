import type { BuildingIconId } from "@/components/icons/EcosystemIcons";

export type ModulePhase = "mvp" | "near-term" | "future-state";

/** Legacy ecosystem status alias */
export type ModuleStatus = "mvp" | "mockup" | "future-state";

export type AthleteTypeId =
  | "youth-foundation"
  | "high-school-recruit"
  | "under-recruited"
  | "club-travel"
  | "college-nil"
  | "transfer-portal"
  | "female-non-revenue"
  | "comeback"
  | "pro-hopeful";

export type TimelineBucketId = "now" | "near-term" | "future-state";

export type RouteAvailability = "live" | "mock" | "future";

/** Honest surface labeling for athlete nav and route maps. */
export type SurfaceStatus = "demo" | "live_beta" | "future" | "internal";

export interface EcosystemModule {
  id: string;
  name: string;
  aliases?: string[];
  description: string;
  users: string[];
  useCases: string[];
  status: ModulePhase;
  accentColor: string;
  buildingId?: BuildingIconId;
}

export interface AthleteTypeStakeholders {
  parent?: string;
  coach?: string;
  sponsor?: string;
  alumni?: string;
}

export interface AthleteType {
  id: AthleteTypeId;
  name: string;
  ageRange?: string;
  primaryProblem: string;
  houzeRole: string;
  modules: string[];
  journey: string[];
  outputs: string[];
  stakeholders: AthleteTypeStakeholders;
}

export interface UseCaseCell {
  relevant: boolean;
  note?: string;
}

export interface UseCaseRow {
  id: string;
  label: string;
  relevance: Record<AthleteTypeId, UseCaseCell>;
}

export interface JourneyStep {
  id: string;
  label: string;
  athleteAction: string;
  houzeAction: string;
  modules: string[];
  output: string;
}

export interface Stakeholder {
  id: string;
  role: string;
  benefits: string[];
}

export interface TimelineBucket {
  id: TimelineBucketId;
  label: string;
  items: string[];
}

export interface HeroCopy {
  headline: string;
  subheadline: string;
  coreLine: string;
  trustLine: string;
  badge: string;
  purpose: string;
}

export interface EndGoalCopy {
  title: string;
  athlete: string;
  family: string;
  coach: string;
  sponsor: string;
  alumni: string;
  school: string;
  closingLine: string;
}

export interface MvpModule {
  id: string;
  name: string;
  routePath?: string;
  phase: ModulePhase;
  description: string;
}

export interface DemoRouteCard {
  title: string;
  href: string;
  description: string;
  availability: RouteAvailability;
  category: "works-now" | "mocked" | "future-state";
}

export interface ProofAsset {
  id: string;
  title: string;
  type: string;
  summary: string;
  capturedAt: string;
}

export interface DemoAthletePassport {
  id: string;
  displayName: string;
  slug: string;
  sport: string;
  position: string;
  gradYear: number;
  school: string;
  location: string;
  archetype: string;
  goals: string[];
  parentSafeSummary: string;
  recruitingReadiness: string;
  sponsorReadiness: string;
  proofAssets: ProofAsset[];
  trainingSnapshot: {
    focus: string;
    sessionsThisMonth: number;
    lastSessionSummary: string;
  };
}

export interface MomentumBreakdown {
  overall: number;
  training: number;
  proof: number;
  visibility: number;
  readiness: number;
  label: string;
}

export interface AutopilotMission {
  id: string;
  title: string;
  description: string;
  status: "draft" | "ready" | "completed";
  draftOnly: boolean;
}

export type FitTier = "strong" | "moderate" | "explore";

export interface RecruiterTarget {
  id: string;
  institutionName: string;
  division: string;
  conference: string;
  fitTier: FitTier;
  positionNeeds: string[];
  publicContactTypes: string[];
  sourceType: string;
  sourceUrl: string;
  consentStatus: "public-directory-only" | "no-direct-contact";
  lastVerified: string;
  lastVerifiedLabel: string;
  confidenceScore: number;
  outreachTask: string;
  followUpStatus: "not-started" | "draft-ready" | "human-review";
}

export interface SportConfig {
  sportCode: string;
  displayName: string;
  enabled: boolean;
  expansionPriority: number;
  note?: string;
}

export interface CrmSegment {
  id: string;
  label: string;
  description: string;
}

export interface CrmMetric {
  id: string;
  label: string;
  value: string;
  status: "not-yet-proven";
}

export interface InvestorProofStatic {
  problem: string;
  familyPain: string;
  solution: string;
  wedge: string;
  whyNow: string;
  mvpModules: string[];
  proofPlan: string[];
  limitations: string[];
  nextMilestones: string[];
  trustLine: string;
  moatLine: string;
  currentProof: string[];
  notYetProven: string[];
}

export interface PublicHealthSafe {
  ok: boolean;
  status: string;
  appName: string;
  appMode: string;
  routeCount: number;
  demoReadonly: boolean;
  timestamp: string;
  readinessLabels: string[];
  dbConfigured: boolean;
  dbReachable: boolean;
  warningsCount: number;
  blockersCount: number;
  /** Full Git SHA baked at build time, or null when unavailable. */
  releaseSha: string | null;
  /** Operator diagnostic — env names and reason codes only. No secrets. */
  legalConfiguration: {
    ready: boolean;
    privateOnboardingAllowed: boolean;
    reasonCodes: string[];
    missing: string[];
    privacyVersion?: string;
    termsVersion?: string;
    privacyContentHash?: string;
    termsContentHash?: string;
    approvalBasis?: string;
    documentsEffectiveAt?: string;
  };
  /** True only after production authenticated-workflow validation. */
  authenticatedWorkflowReady: boolean;
  /**
   * Stricter than `ok`. Public liveness may stay `ok: true` while launch
   * blockers remain. Production deploy must require this flag.
   */
  launchReady: boolean;
  launchBlockers: string[];
}

export function toLegacyModuleStatus(phase: ModulePhase): ModuleStatus {
  if (phase === "near-term") return "mockup";
  return phase;
}
