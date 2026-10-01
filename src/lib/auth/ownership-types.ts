import "server-only";

import type {
  AthleteRelationshipType,
  AthleteUserRelationshipRow,
  AnonymousAthleteClaimRow,
  OwnershipAuditAction,
  AccountStatus,
} from "@/db/schema";

/** Permission scopes aligned with athlete-graph visibility + recruiting writes. */
export type PermissionScopeBundle = {
  read: string[];
  write: string[];
};

export type InternalUserRecord = {
  id: string;
  email: string;
  fullName: string;
  role: "athlete" | "guardian" | "admin";
  clerkSubject: string | null;
  accountStatus: AccountStatus;
  activeAthleteId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type AthleteRecord = {
  id: string;
  userId: string;
  displayName: string;
  gradYear: number;
  classification: string;
  primarySport: string;
  positionCode: string | null;
  homeState: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type OwnershipAuditRecord = {
  id: string;
  action: OwnershipAuditAction;
  actorUserId: string | null;
  athleteId: string | null;
  entityType: string;
  entityId: string;
  summary: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
};

export type CreateAthleteInput = {
  userId: string;
  displayName: string;
  gradYear: number;
  classification?: string;
  primarySport?: string;
  positionCode?: string | null;
  homeState?: string | null;
};

export type CreateRelationshipInput = {
  athleteId: string;
  userId: string;
  relationshipType: AthleteRelationshipType;
  permissionScope: PermissionScopeBundle;
  status: "pending" | "active" | "revoked";
  createdByUserId?: string | null;
  acceptedAt?: Date | null;
};

export type CreateClaimInput = {
  claimTokenHash: string;
  recruitingSessionId: string;
  anonymousAthleteKey: string;
  expiresAt: Date;
  metadata?: Record<string, unknown>;
};

export type ClaimConsumeResult = {
  claim: AnonymousAthleteClaimRow;
  athlete: AthleteRecord;
  relationship: AthleteUserRelationshipRow;
};

export type AtomicClaimOwnershipInput = {
  claimId: string;
  userId: string;
  recruitingSessionId: string;
  displayName: string;
  gradYear: number;
  permissionScope: PermissionScopeBundle;
  claimedAt: Date;
};

export type AtomicClaimOwnershipResult = {
  athlete: AthleteRecord;
  relationship: AthleteUserRelationshipRow;
};

export type PolicyAcknowledgementRecord = {
  id: string;
  userId: string;
  athleteId: string | null;
  documentType: "privacy" | "terms";
  version: string;
  acceptedAt: Date;
};

export type InsertPolicyAcknowledgementsInput = {
  userId: string;
  athleteId: string | null;
  source: "participant_setup" | "football_save";
  privacyVersion: string;
  termsVersion: string;
  acceptedAt: Date;
  youthPath?: boolean;
  guardianAcknowledged?: boolean;
  metadata?: Record<string, unknown>;
};

/**
 * Repository boundary so authorization logic is testable without Postgres
 * while production uses the Drizzle-backed store.
 */
export interface OwnershipStore {
  findUserById(id: string): Promise<InternalUserRecord | null>;
  findUserByClerkSubject(subject: string): Promise<InternalUserRecord | null>;
  findUserByEmail(email: string): Promise<InternalUserRecord | null>;
  insertUser(input: {
    email: string;
    fullName: string;
    clerkSubject?: string | null;
    role?: "athlete" | "guardian" | "admin";
  }): Promise<InternalUserRecord>;
  linkClerkSubject(
    id: string,
    clerkSubject: string,
  ): Promise<InternalUserRecord>;
  updateUserProfile(
    id: string,
    patch: { email?: string; fullName?: string },
  ): Promise<InternalUserRecord>;
  setAccountStatus(
    id: string,
    status: AccountStatus,
  ): Promise<InternalUserRecord>;

  findAthleteById(id: string): Promise<AthleteRecord | null>;
  insertAthlete(input: CreateAthleteInput): Promise<AthleteRecord>;
  updateAthlete(
    id: string,
    patch: {
      displayName?: string;
      gradYear?: number;
      classification?: string;
      primarySport?: string;
      positionCode?: string | null;
      homeState?: string | null;
    },
  ): Promise<AthleteRecord>;
  updateRecruitingSessionAthleteId(
    sessionId: string,
    athleteId: string,
  ): Promise<boolean>;
  findRecruitingSessionAthleteId(sessionId: string): Promise<string | null>;

  findActiveRelationship(
    userId: string,
    athleteId: string,
  ): Promise<AthleteUserRelationshipRow | null>;
  listActiveRelationshipsForUser(
    userId: string,
  ): Promise<AthleteUserRelationshipRow[]>;
  insertRelationship(
    input: CreateRelationshipInput,
  ): Promise<AthleteUserRelationshipRow>;
  revokeRelationship(
    id: string,
    revokedAt?: Date,
  ): Promise<AthleteUserRelationshipRow | null>;

  insertClaim(input: CreateClaimInput): Promise<AnonymousAthleteClaimRow>;
  findClaimByTokenHash(
    claimTokenHash: string,
  ): Promise<AnonymousAthleteClaimRow | null>;
  findOpenClaimBySessionId(
    sessionId: string,
  ): Promise<AnonymousAthleteClaimRow | null>;
  findClaimedBySessionId(
    sessionId: string,
  ): Promise<AnonymousAthleteClaimRow | null>;
  markClaimClaimed(input: {
    claimId: string;
    userId: string;
    athleteId: string;
    claimedAt: Date;
  }): Promise<AnonymousAthleteClaimRow | null>;
  markClaimInvalidated(
    claimId: string,
    invalidatedAt?: Date,
  ): Promise<AnonymousAthleteClaimRow | null>;

  /**
   * Workers/Neon HTTP fast path: lock the open claim and persist all required
   * ownership rows in one atomic SQL statement.
   */
  consumeOpenClaimWithOwnership?(
    input: AtomicClaimOwnershipInput,
  ): Promise<AtomicClaimOwnershipResult | null>;

  insertAudit(input: {
    action: OwnershipAuditAction;
    actorUserId?: string | null;
    athleteId?: string | null;
    entityType: string;
    entityId: string;
    summary?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<OwnershipAuditRecord>;

  setActiveAthleteId(userId: string, athleteId: string): Promise<void>;
  ensureAthleteProfile(athleteId: string): Promise<void>;
  insertPolicyAcknowledgements(
    input: InsertPolicyAcknowledgementsInput,
  ): Promise<PolicyAcknowledgementRecord[]>;
  listPolicyAcknowledgementsForUser(
    userId: string,
  ): Promise<PolicyAcknowledgementRecord[]>;

  /** Atomic claim consumption when a transactional backend is available. */
  runInTransaction?<T>(fn: (store: OwnershipStore) => Promise<T>): Promise<T>;
}
