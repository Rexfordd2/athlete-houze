import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import {
  db,
  dbSupportsTransactions,
  getWorkerNeonSql,
  type DbClient,
  type DbExecutor,
} from "@/db/client";
import {
  anonymousAthleteClaims,
  athleteProfiles,
  athleteUserRelationships,
  athletes,
  consentRecords,
  ownershipAuditEvents,
  recruitingBoardSessions,
  users,
} from "@/db/schema";
import { CONSENT_RECORD_VERSION } from "@/lib/privacy/types";
import type {
  AthleteRecord,
  AtomicClaimOwnershipInput,
  CreateAthleteInput,
  CreateClaimInput,
  CreateRelationshipInput,
  InsertPolicyAcknowledgementsInput,
  InternalUserRecord,
  OwnershipAuditRecord,
  OwnershipStore,
  PolicyAcknowledgementRecord,
} from "./ownership-types";
import { explicitStoredSport } from "@/lib/athlete-houze/customer-sports";
import { redactOwnershipAuditMetadata } from "./ownership-memory-store";

function mapUser(
  row: typeof users.$inferSelect,
): InternalUserRecord {
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    role: row.role,
    clerkSubject: row.clerkSubject ?? null,
    accountStatus: row.accountStatus,
    activeAthleteId: row.activeAthleteId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapAthlete(row: typeof athletes.$inferSelect): AthleteRecord {
  return {
    id: row.id,
    userId: row.userId,
    displayName: row.displayName,
    gradYear: row.gradYear,
    classification: row.classification ?? "adult",
    primarySport: explicitStoredSport(row.primarySport) ?? "",
    positionCode: row.positionCode ?? null,
    homeState: row.homeState ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

type AtomicClaimOwnershipRow = {
  athlete_id: string;
  athlete_user_id: string;
  display_name: string;
  grad_year: number;
  primary_sport: string | null;
  athlete_created_at: string | Date;
  athlete_updated_at: string | Date;
  relationship_id: string;
  relationship_type: "athlete_self";
  permission_scope: { read: string[]; write: string[] };
  relationship_status: "active";
  relationship_created_at: string | Date;
  accepted_at: string | Date;
  created_by_user_id: string;
};

async function consumeOpenClaimWithOwnershipOnNeon(
  input: AtomicClaimOwnershipInput,
): Promise<{
  athlete: AthleteRecord;
  relationship: typeof athleteUserRelationships.$inferSelect;
} | null> {
  const sql = getWorkerNeonSql();
  const permissionScope = JSON.stringify(input.permissionScope);
  const rows = (await sql`
    with locked_claim as materialized (
      select claim.id
      from anonymous_athlete_claims claim
      inner join recruiting_board_sessions session
        on session.id = claim.recruiting_session_id
      where claim.id = ${input.claimId}::uuid
        and claim.recruiting_session_id = ${input.recruitingSessionId}::uuid
        and claim.status = 'open'
      for update of claim
    ),
    inserted_athlete as (
      insert into athletes (user_id, display_name, grad_year, primary_sport)
      select
        ${input.userId}::uuid,
        ${input.displayName},
        ${input.gradYear},
        'football'
      from locked_claim
      returning *
    ),
    inserted_relationship as (
      insert into athlete_user_relationships (
        athlete_id,
        user_id,
        relationship_type,
        permission_scope,
        status,
        created_by_user_id,
        accepted_at
      )
      select
        athlete.id,
        ${input.userId}::uuid,
        'athlete_self',
        ${permissionScope}::jsonb,
        'active',
        ${input.userId}::uuid,
        ${input.claimedAt}
      from inserted_athlete athlete
      returning *
    ),
    linked_session as (
      update recruiting_board_sessions session
      set
        athlete_id = athlete.id::text,
        updated_at = ${input.claimedAt}
      from inserted_athlete athlete, inserted_relationship relationship
      where session.id = ${input.recruitingSessionId}::uuid
      returning session.id
    ),
    claimed as (
      update anonymous_athlete_claims claim
      set
        status = 'claimed',
        user_id = ${input.userId}::uuid,
        athlete_id = athlete.id,
        claimed_at = ${input.claimedAt}
      from inserted_athlete athlete, linked_session session
      where claim.id = ${input.claimId}::uuid
        and claim.status = 'open'
      returning claim.id
    ),
    inserted_audits as (
      insert into ownership_audit_events (
        action,
        actor_user_id,
        athlete_id,
        entity_type,
        entity_id,
        summary,
        metadata
      )
      select
        audit.action::ownership_audit_action,
        ${input.userId}::uuid,
        athlete.id,
        audit.entity_type,
        case
          when audit.entity_type = 'anonymous_claim' then claimed.id::text
          else relationship.id::text
        end,
        audit.summary,
        audit.metadata::jsonb
      from claimed
      cross join inserted_athlete athlete
      cross join inserted_relationship relationship
      cross join lateral (
        values
          (
            'athlete_ownership_created',
            'athlete_user_relationship',
            'athlete_self ownership created via claim',
            '{"relationshipType":"athlete_self"}'
          ),
          (
            'anonymous_claim_completed',
            'anonymous_claim',
            'Anonymous recruiting session claimed',
            '{"sessionBound":true}'
          ),
          (
            'relationship_granted',
            'athlete_user_relationship',
            'athlete_self granted',
            '{"relationshipType":"athlete_self"}'
          )
      ) as audit(action, entity_type, summary, metadata)
      returning id
    )
    select
      athlete.id as athlete_id,
      athlete.user_id as athlete_user_id,
      athlete.display_name,
      athlete.grad_year,
      athlete.primary_sport,
      athlete.created_at as athlete_created_at,
      athlete.updated_at as athlete_updated_at,
      relationship.id as relationship_id,
      relationship.relationship_type,
      relationship.permission_scope,
      relationship.status as relationship_status,
      relationship.created_at as relationship_created_at,
      relationship.accepted_at,
      relationship.created_by_user_id
    from claimed
    cross join inserted_athlete athlete
    cross join inserted_relationship relationship
    where exists (select 1 from inserted_audits)
  `) as AtomicClaimOwnershipRow[];

  const row = rows[0];
  if (!row) return null;
  return {
    athlete: {
      id: row.athlete_id,
      userId: row.athlete_user_id,
      displayName: row.display_name,
      gradYear: Number(row.grad_year),
      classification: "adult",
      primarySport: explicitStoredSport(row.primary_sport) ?? "",
      positionCode: null,
      homeState: null,
      createdAt: new Date(row.athlete_created_at),
      updatedAt: new Date(row.athlete_updated_at),
    },
    relationship: {
      id: row.relationship_id,
      athleteId: row.athlete_id,
      userId: row.athlete_user_id,
      relationshipType: row.relationship_type,
      permissionScope: row.permission_scope,
      status: row.relationship_status,
      createdAt: new Date(row.relationship_created_at),
      acceptedAt: new Date(row.accepted_at),
      revokedAt: null,
      createdByUserId: row.created_by_user_id,
    },
  };
}

export function createDrizzleOwnershipStore(
  executor: DbExecutor = db,
): OwnershipStore {
  const store: OwnershipStore = {
    async findUserById(id) {
      const [row] = await executor
        .select()
        .from(users)
        .where(eq(users.id, id))
        .limit(1);
      return row ? mapUser(row) : null;
    },
    async findUserByClerkSubject(subject) {
      const [row] = await executor
        .select()
        .from(users)
        .where(eq(users.clerkSubject, subject))
        .limit(1);
      return row ? mapUser(row) : null;
    },
    async findUserByEmail(email) {
      const [row] = await executor
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      return row ? mapUser(row) : null;
    },
    async insertUser(input) {
      const [row] = await executor
        .insert(users)
        .values({
          email: input.email,
          fullName: input.fullName,
          clerkSubject: input.clerkSubject ?? null,
          role: input.role ?? "athlete",
          accountStatus: "active",
        })
        .returning();
      if (row) return mapUser(row);
      if (input.clerkSubject) {
        const existing = await store.findUserByClerkSubject(input.clerkSubject);
        if (existing) return existing;
      }
      throw new Error("insert_user_failed");
    },
    async linkClerkSubject(id, clerkSubject) {
      const [row] = await executor
        .update(users)
        .set({ clerkSubject, updatedAt: new Date() })
        .where(and(eq(users.id, id), isNull(users.clerkSubject)))
        .returning();
      if (row) return mapUser(row);
      const existing = await store.findUserById(id);
      if (existing?.clerkSubject === clerkSubject) return existing;
      throw new Error("unique_clerk_subject");
    },
    async updateUserProfile(id, patch) {
      const [row] = await executor
        .update(users)
        .set({
          ...(patch.email ? { email: patch.email } : {}),
          ...(patch.fullName ? { fullName: patch.fullName } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning();
      if (!row) throw new Error("user_not_found");
      return mapUser(row);
    },
    async setAccountStatus(id, status) {
      const [row] = await executor
        .update(users)
        .set({ accountStatus: status, updatedAt: new Date() })
        .where(eq(users.id, id))
        .returning();
      if (!row) throw new Error("user_not_found");
      return mapUser(row);
    },
    async findAthleteById(id) {
      const [row] = await executor
        .select()
        .from(athletes)
        .where(eq(athletes.id, id))
        .limit(1);
      return row ? mapAthlete(row) : null;
    },
    async insertAthlete(input: CreateAthleteInput) {
      const [row] = await executor
        .insert(athletes)
        .values({
          userId: input.userId,
          displayName: input.displayName,
          gradYear: input.gradYear,
          classification: input.classification ?? "adult",
          primarySport: explicitStoredSport(input.primarySport),
          positionCode: input.positionCode ?? null,
          homeState: input.homeState ?? null,
        })
        .returning();
      if (!row) throw new Error("insert_athlete_failed");
      return mapAthlete(row);
    },
    async updateAthlete(id, patch) {
      const [row] = await executor
        .update(athletes)
        .set({
          ...(patch.displayName !== undefined
            ? { displayName: patch.displayName }
            : {}),
          ...(patch.gradYear !== undefined ? { gradYear: patch.gradYear } : {}),
          ...(patch.classification !== undefined
            ? { classification: patch.classification }
            : {}),
          ...(patch.primarySport !== undefined
            ? { primarySport: patch.primarySport }
            : {}),
          ...(patch.positionCode !== undefined
            ? { positionCode: patch.positionCode }
            : {}),
          ...(patch.homeState !== undefined ? { homeState: patch.homeState } : {}),
          updatedAt: new Date(),
        })
        .where(eq(athletes.id, id))
        .returning();
      if (!row) throw new Error("athlete_not_found");
      return mapAthlete(row);
    },
    async updateRecruitingSessionAthleteId(sessionId, athleteId) {
      const updated = await executor
        .update(recruitingBoardSessions)
        .set({ athleteId, updatedAt: new Date() })
        .where(eq(recruitingBoardSessions.id, sessionId))
        .returning({ id: recruitingBoardSessions.id });
      return updated.length > 0;
    },
    async findRecruitingSessionAthleteId(sessionId) {
      const [row] = await executor
        .select({ athleteId: recruitingBoardSessions.athleteId })
        .from(recruitingBoardSessions)
        .where(eq(recruitingBoardSessions.id, sessionId))
        .limit(1);
      return row?.athleteId ?? null;
    },
    async findActiveRelationship(userId, athleteId) {
      const [row] = await executor
        .select()
        .from(athleteUserRelationships)
        .where(
          and(
            eq(athleteUserRelationships.userId, userId),
            eq(athleteUserRelationships.athleteId, athleteId),
            eq(athleteUserRelationships.status, "active"),
          ),
        )
        .limit(1);
      return row ?? null;
    },
    async listActiveRelationshipsForUser(userId) {
      return executor
        .select()
        .from(athleteUserRelationships)
        .where(
          and(
            eq(athleteUserRelationships.userId, userId),
            eq(athleteUserRelationships.status, "active"),
          ),
        );
    },
    async insertRelationship(input: CreateRelationshipInput) {
      const [row] = await executor
        .insert(athleteUserRelationships)
        .values({
          athleteId: input.athleteId,
          userId: input.userId,
          relationshipType: input.relationshipType,
          permissionScope: input.permissionScope,
          status: input.status,
          createdByUserId: input.createdByUserId ?? null,
          acceptedAt:
            input.acceptedAt ?? (input.status === "active" ? new Date() : null),
        })
        .returning();
      if (!row) throw new Error("insert_relationship_failed");
      return row;
    },
    async revokeRelationship(id, revokedAt = new Date()) {
      const [row] = await executor
        .update(athleteUserRelationships)
        .set({ status: "revoked", revokedAt })
        .where(eq(athleteUserRelationships.id, id))
        .returning();
      return row ?? null;
    },
    async insertClaim(input: CreateClaimInput) {
      const [row] = await executor
        .insert(anonymousAthleteClaims)
        .values({
          claimTokenHash: input.claimTokenHash,
          recruitingSessionId: input.recruitingSessionId,
          anonymousAthleteKey: input.anonymousAthleteKey,
          expiresAt: input.expiresAt,
          metadata: input.metadata ?? {},
          status: "open",
        })
        .returning();
      if (!row) throw new Error("insert_claim_failed");
      return row;
    },
    async findClaimByTokenHash(claimTokenHash) {
      const [row] = await executor
        .select()
        .from(anonymousAthleteClaims)
        .where(eq(anonymousAthleteClaims.claimTokenHash, claimTokenHash))
        .limit(1);
      return row ?? null;
    },
    async findOpenClaimBySessionId(sessionId) {
      const [row] = await executor
        .select()
        .from(anonymousAthleteClaims)
        .where(
          and(
            eq(anonymousAthleteClaims.recruitingSessionId, sessionId),
            eq(anonymousAthleteClaims.status, "open"),
          ),
        )
        .limit(1);
      return row ?? null;
    },
    async findClaimedBySessionId(sessionId) {
      const [row] = await executor
        .select()
        .from(anonymousAthleteClaims)
        .where(
          and(
            eq(anonymousAthleteClaims.recruitingSessionId, sessionId),
            eq(anonymousAthleteClaims.status, "claimed"),
          ),
        )
        .limit(1);
      return row ?? null;
    },
    async markClaimClaimed(input) {
      const [row] = await executor
        .update(anonymousAthleteClaims)
        .set({
          status: "claimed",
          userId: input.userId,
          athleteId: input.athleteId,
          claimedAt: input.claimedAt,
        })
        .where(
          and(
            eq(anonymousAthleteClaims.id, input.claimId),
            eq(anonymousAthleteClaims.status, "open"),
          ),
        )
        .returning();
      return row ?? null;
    },
    async markClaimInvalidated(claimId, invalidatedAt = new Date()) {
      const [row] = await executor
        .update(anonymousAthleteClaims)
        .set({ status: "invalidated", invalidatedAt })
        .where(eq(anonymousAthleteClaims.id, claimId))
        .returning();
      return row ?? null;
    },
    ...(!dbSupportsTransactions()
      ? {
          consumeOpenClaimWithOwnership:
            consumeOpenClaimWithOwnershipOnNeon,
        }
      : {}),
    async insertAudit(input) {
      const [row] = await executor
        .insert(ownershipAuditEvents)
        .values({
          action: input.action,
          actorUserId: input.actorUserId ?? null,
          athleteId: input.athleteId ?? null,
          entityType: input.entityType,
          entityId: input.entityId,
          summary: input.summary ?? null,
          metadata: redactOwnershipAuditMetadata(input.metadata),
        })
        .returning();
      if (!row) throw new Error("insert_audit_failed");
      return {
        id: row.id,
        action: row.action,
        actorUserId: row.actorUserId,
        athleteId: row.athleteId,
        entityType: row.entityType,
        entityId: row.entityId,
        summary: row.summary,
        metadata: row.metadata,
        createdAt: row.createdAt,
      } satisfies OwnershipAuditRecord;
    },
    async setActiveAthleteId(userId, athleteId) {
      const [row] = await executor
        .update(users)
        .set({ activeAthleteId: athleteId, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning({ id: users.id });
      if (!row) throw new Error("user_not_found");
    },
    async ensureAthleteProfile(athleteId) {
      await executor
        .insert(athleteProfiles)
        .values({
          athleteId,
          archetype: "unspecified",
          brandLane: "unspecified",
          goals: [],
          strengths: [],
          weaknesses: [],
        })
        .onConflictDoNothing({
          target: athleteProfiles.athleteId,
        });
    },
    async insertPolicyAcknowledgements(input: InsertPolicyAcknowledgementsInput) {
      const acceptedAt = input.acceptedAt;
      const results: PolicyAcknowledgementRecord[] = [];
      for (const documentType of ["privacy", "terms"] as const) {
        const version =
          documentType === "privacy" ? input.privacyVersion : input.termsVersion;
        if (!version.trim()) {
          continue;
        }
        const [existing] = await executor
          .select({
            id: consentRecords.id,
            userId: consentRecords.userId,
            athleteId: consentRecords.athleteId,
            documentType: consentRecords.documentType,
            policyVersion: consentRecords.policyVersion,
            createdAt: consentRecords.createdAt,
          })
          .from(consentRecords)
          .where(
            and(
              eq(consentRecords.userId, input.userId),
              eq(consentRecords.documentType, documentType),
              eq(consentRecords.policyVersion, version),
            ),
          )
          .limit(1);
        if (existing?.id && existing.userId) {
          results.push({
            id: existing.id,
            userId: existing.userId,
            athleteId: existing.athleteId ?? null,
            documentType,
            version,
            acceptedAt: existing.createdAt,
          });
          continue;
        }
        try {
          const [row] = await executor
            .insert(consentRecords)
            .values({
              userId: input.userId,
              athleteId: input.athleteId,
              source: input.source,
              version: CONSENT_RECORD_VERSION,
              policyVersion: version,
              termsVersion: input.termsVersion,
              documentType,
              youthPath: Boolean(input.youthPath),
              guardianAcknowledged: Boolean(input.guardianAcknowledged),
              metadata: redactOwnershipAuditMetadata({
                ...(input.metadata ?? {}),
                privacyVersion: input.privacyVersion,
                termsVersion: input.termsVersion,
                acknowledgedAt: acceptedAt.toISOString(),
                persistence: "postgres",
              }),
              createdAt: acceptedAt,
            })
            .returning();
          if (!row) throw new Error("insert_consent_failed");
          results.push({
            id: row.id,
            userId: input.userId,
            athleteId: input.athleteId,
            documentType,
            version,
            acceptedAt: row.createdAt,
          });
        } catch (err) {
          const [raced] = await executor
            .select({
              id: consentRecords.id,
              userId: consentRecords.userId,
              athleteId: consentRecords.athleteId,
              documentType: consentRecords.documentType,
              policyVersion: consentRecords.policyVersion,
              createdAt: consentRecords.createdAt,
            })
            .from(consentRecords)
            .where(
              and(
                eq(consentRecords.userId, input.userId),
                eq(consentRecords.documentType, documentType),
                eq(consentRecords.policyVersion, version),
              ),
            )
            .limit(1);
          if (raced?.id && raced.userId) {
            results.push({
              id: raced.id,
              userId: raced.userId,
              athleteId: raced.athleteId ?? null,
              documentType,
              version,
              acceptedAt: raced.createdAt,
            });
            continue;
          }
          throw err;
        }
      }
      return results;
    },
    async listPolicyAcknowledgementsForUser(userId) {
      const rows = await executor
        .select()
        .from(consentRecords)
        .where(eq(consentRecords.userId, userId));
      return rows
        .filter(
          (row): row is typeof row & { userId: string; documentType: "privacy" | "terms" } =>
            Boolean(row.userId) &&
            (row.documentType === "privacy" || row.documentType === "terms"),
        )
        .map((row) => ({
          id: row.id,
          userId: row.userId,
          athleteId: row.athleteId ?? null,
          documentType: row.documentType,
          version: row.policyVersion,
          acceptedAt: row.createdAt,
        }));
    },
    async runInTransaction(fn) {
      // Neon HTTP (Cloudflare Workers) cannot run Drizzle transactions.
      if (!dbSupportsTransactions()) {
        return fn(store);
      }
      const client = executor as DbClient;
      if (typeof client.transaction !== "function") {
        return fn(store);
      }
      return client.transaction(async (tx) => {
        return fn(createDrizzleOwnershipStore(tx));
      });
    },
  };

  return store;
}

let defaultStore: OwnershipStore | null = null;
let memoryOverride: OwnershipStore | null = null;

export function getOwnershipStore(): OwnershipStore {
  if (memoryOverride) return memoryOverride;
  if (!defaultStore) defaultStore = createDrizzleOwnershipStore();
  return defaultStore;
}

/** Test-only override. */
export function useOwnershipStoreForTests(store: OwnershipStore | null) {
  memoryOverride = store;
}
