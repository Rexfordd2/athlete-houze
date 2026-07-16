import "server-only";

import { and, eq } from "drizzle-orm";
import {
  db,
  dbSupportsTransactions,
  type DbClient,
  type DbExecutor,
} from "@/db/client";
import {
  anonymousAthleteClaims,
  athleteUserRelationships,
  athletes,
  ownershipAuditEvents,
  recruitingBoardSessions,
  users,
} from "@/db/schema";
import type {
  AthleteRecord,
  CreateAthleteInput,
  CreateClaimInput,
  CreateRelationshipInput,
  InternalUserRecord,
  OwnershipAuditRecord,
  OwnershipStore,
} from "./ownership-types";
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
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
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
    async insertUser(input) {
      const [row] = await executor
        .insert(users)
        .values({
          email: input.email,
          fullName: input.fullName,
          clerkSubject: input.clerkSubject,
          role: input.role ?? "athlete",
          accountStatus: "active",
        })
        .returning();
      if (!row) throw new Error("insert_user_failed");
      return mapUser(row);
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
        })
        .returning();
      if (!row) throw new Error("insert_athlete_failed");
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
