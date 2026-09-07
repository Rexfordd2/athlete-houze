import type { AthleteRelationshipType } from "@/db/schema";
import type {
  AthleteDataVisibility,
  AthleteGraphDomain,
  GraphAuditAction,
  StakeholderDeliveryChannel,
  StakeholderDeliveryStatus,
  StakeholderInvitationStatus,
  StakeholderLinkStatus,
  StakeholderRole,
  SupportCheckInKind,
  SupportCheckInRequestStatus,
} from "@/db/schema/athlete-graph";

export type SupportProductRole =
  | "athlete"
  | "parent_or_guardian"
  | "coach"
  | "trainer_or_specialist"
  | "operator";

export type SupportPrincipal =
  | { kind: "athlete"; athleteId: string; userId?: string | null; label?: string }
  | {
      kind: "stakeholder";
      athleteId: string;
      linkId: string;
      role: StakeholderRole;
      userId?: string | null;
      label?: string;
    };

export interface SupportStakeholderLink {
  id: string;
  athleteId: string;
  userId: string | null;
  guardianId: string | null;
  role: StakeholderRole;
  status: StakeholderLinkStatus;
  displayLabel: string | null;
  canReadScopes: AthleteDataVisibility[];
  canWriteScopes: AthleteDataVisibility[];
  authorizedDomains: AthleteGraphDomain[];
  invitedAt: string | null;
  activatedAt: string | null;
  revokedAt: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface SupportInvitation {
  id: string;
  stakeholderLinkId: string;
  athleteId: string;
  role: StakeholderRole;
  tokenHash: string;
  tokenPrefix: string;
  status: StakeholderInvitationStatus;
  deliveryChannel: StakeholderDeliveryChannel;
  deliveryStatus: StakeholderDeliveryStatus;
  deliveryDetail: string | null;
  expiresAt: string;
  acceptedAt: string | null;
  acceptedUserId: string | null;
  createdByUserId: string | null;
  createdByLabel: string | null;
  revokedAt: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface SupportAuditEvent {
  id: string;
  athleteId: string;
  actorUserId: string | null;
  actorLabel: string | null;
  action: GraphAuditAction | "revoke" | "check_in_submitted" | "check_in_requested";
  entityType: string;
  entityId: string;
  summary: string;
  beforeJson: Record<string, unknown> | null;
  afterJson: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AthleteCheckInPayload {
  actionsCompleted: string;
  win: string;
  challenge: string;
  barrier: string;
  lesson: string;
  helpNeeded: string;
  optionalEvidence?: string;
}

export interface ParentPulsePayload {
  observedChange: string;
  logisticalBarrier: string;
  academicStability: string;
  supportNeeded: string;
  progressNoticed: string;
}

export interface CoachVerificationPayload {
  attendanceOrIntent: string;
  currentStrength: string;
  limitingFactor: string;
  recommendation: string;
  optionalEvidence?: string;
}

export interface TrainerCheckInPayload {
  domainFocus: string;
  readinessNote: string;
  limitingFactor: string;
  nextFocus: string;
  optionalEvidence?: string;
}

export type SupportCheckInPayload =
  | AthleteCheckInPayload
  | ParentPulsePayload
  | CoachVerificationPayload
  | TrainerCheckInPayload
  | Record<string, unknown>;

export interface SupportCheckInRequest {
  id: string;
  athleteId: string;
  stakeholderLinkId: string | null;
  kind: SupportCheckInKind;
  triggerKey: string;
  status: SupportCheckInRequestStatus;
  visibility: AthleteDataVisibility;
  dueAt: string | null;
  completedAt: string | null;
  completedCheckInId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface SupportCheckIn {
  id: string;
  athleteId: string;
  stakeholderLinkId: string | null;
  requestId: string | null;
  kind: SupportCheckInKind;
  role: StakeholderRole | "athlete" | null;
  visibility: AthleteDataVisibility;
  payload: SupportCheckInPayload;
  actorUserId: string | null;
  actorLabel: string | null;
  submittedAt: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTeamState {
  athleteId: string;
  athleteDisplayName: string;
  isYouth: boolean;
  links: SupportStakeholderLink[];
  invitations: SupportInvitation[];
  requests: SupportCheckInRequest[];
  checkIns: SupportCheckIn[];
  auditEvents: SupportAuditEvent[];
  updatedAt: string;
}

export interface CheckInSignals {
  filmGap?: boolean;
  coachVerifyNeeded?: boolean;
  recoveryFloorActive?: boolean;
  academicFloorActive?: boolean;
  openBarrierDomains?: AthleteGraphDomain[];
  shareEscalationPending?: boolean;
  labAwaitingConfirm?: boolean;
  overdueReviewDays?: number;
}

export interface InviteCreateResult {
  link: SupportStakeholderLink;
  invitation: SupportInvitation;
  rawToken: string;
  invitePath: string;
  deliveryMessage: string;
}

export interface SupportTeamOverview {
  athleteId: string;
  athleteDisplayName: string;
  isYouth: boolean;
  links: Array<{
    id: string;
    role: string;
    roleLabel: string;
    status: string;
    displayLabel: string | null;
    canReadScopes: string[];
    invitedAt: string | null;
    activatedAt: string | null;
  }>;
  pendingInvites: Array<{
    id: string;
    role: string;
    roleLabel: string;
    tokenPrefix: string;
    expiresAt: string;
    deliveryStatus: string;
    deliveryChannel: string;
  }>;
  openRequests: Array<{
    id: string;
    kind: string;
    triggerKey: string;
    dueAt: string | null;
    visibility: string;
  }>;
  checkIns: SupportCheckIn[];
  recentAudit: SupportAuditEvent[];
  deliveryHonestyNote: string;
}

export const ROLE_READ_CEILINGS: Record<
  StakeholderRole,
  readonly AthleteDataVisibility[]
> = {
  guardian: [
    "athlete_and_guardian",
    "support_team",
    "coach_relevant",
    "share_safe_passport",
  ],
  coach: ["coach_relevant", "share_safe_passport"],
  trainer: ["support_team", "coach_relevant", "share_safe_passport"],
  operator: [
    "athlete_private",
    "athlete_and_guardian",
    "support_team",
    "coach_relevant",
    "share_safe_passport",
    "operator_only",
  ],
  other: [],
};

export const ROLE_WRITE_CEILINGS: Record<
  StakeholderRole,
  readonly AthleteDataVisibility[]
> = {
  guardian: ["athlete_and_guardian", "support_team"],
  coach: ["coach_relevant"],
  trainer: ["support_team", "coach_relevant"],
  operator: [
    "athlete_private",
    "athlete_and_guardian",
    "support_team",
    "coach_relevant",
    "share_safe_passport",
    "operator_only",
  ],
  other: [],
};

export const TRAINER_DEFAULT_DOMAINS: readonly AthleteGraphDomain[] = [
  "physical_capacity",
  "movement_quality",
  "recovery_availability",
];

export const INVITE_TTL_DAYS: Record<StakeholderRole, number> = {
  guardian: 14,
  coach: 7,
  trainer: 7,
  operator: 2,
  other: 7,
};

export function productRoleFromStakeholder(
  role: StakeholderRole,
): SupportProductRole {
  switch (role) {
    case "guardian":
      return "parent_or_guardian";
    case "trainer":
      return "trainer_or_specialist";
    case "coach":
      return "coach";
    case "operator":
      return "operator";
    default:
      return "operator";
  }
}

const STAKEHOLDER_ROLE_FOR_RELATIONSHIP: Record<
  AthleteRelationshipType,
  StakeholderRole | null
> = {
  athlete_self: null,
  guardian: "guardian",
  coach: "coach",
  trainer: "trainer",
  authorized_operator: "operator",
};

/** The stakeholder role an ownership relationship corresponds to, if any. */
export function stakeholderRoleForRelationship(
  type: AthleteRelationshipType,
): StakeholderRole | null {
  return STAKEHOLDER_ROLE_FOR_RELATIONSHIP[type];
}

export function viewerRoleLabel(type: AthleteRelationshipType): string {
  const role = stakeholderRoleForRelationship(type);
  return role ? stakeholderRoleLabel(role) : "Athlete";
}

export function stakeholderRoleLabel(role: StakeholderRole): string {
  switch (role) {
    case "guardian":
      return "Parent / guardian";
    case "coach":
      return "Coach";
    case "trainer":
      return "Trainer / specialist";
    case "operator":
      return "Athlete Houze operator";
    default:
      return "Support member";
  }
}
