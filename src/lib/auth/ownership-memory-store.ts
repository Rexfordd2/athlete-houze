import { createHash, randomBytes, randomUUID } from "node:crypto";
import { explicitStoredSport } from "@/lib/athlete-houze/customer-sports";
import type {
  AnonymousAthleteClaimRow,
  AthleteUserRelationshipRow,
  OwnershipAuditAction,
} from "@/db/schema";
import type {
  AthleteRecord,
  CreateAthleteInput,
  CreateClaimInput,
  CreateRelationshipInput,
  InsertPolicyAcknowledgementsInput,
  InternalUserRecord,
  OwnershipAuditRecord,
  OwnershipStore,
  PolicyAcknowledgementRecord,
} from "./ownership-types";

function cloneScope(scope: { read: string[]; write: string[] }) {
  return { read: [...scope.read], write: [...scope.write] };
}

/** Deterministic in-memory ownership store for unit tests. */
export function createMemoryOwnershipStore(): OwnershipStore {
  const users = new Map<string, InternalUserRecord>();
  const usersBySubject = new Map<string, string>();
  const athletes = new Map<string, AthleteRecord>();
  const relationships = new Map<string, AthleteUserRelationshipRow>();
  const claims = new Map<string, AnonymousAthleteClaimRow>();
  const claimsByHash = new Map<string, string>();
  const sessionAthlete = new Map<string, string>();
  const audits: OwnershipAuditRecord[] = [];
  const profiles = new Set<string>();
  const acknowledgements: PolicyAcknowledgementRecord[] = [];

  function snapshotState() {
    return {
      users: new Map(
        [...users.entries()].map(([id, row]) => [id, { ...row }]),
      ),
      usersBySubject: new Map(usersBySubject),
      athletes: new Map(
        [...athletes.entries()].map(([id, row]) => [id, { ...row }]),
      ),
      relationships: new Map(
        [...relationships.entries()].map(([id, row]) => [
          id,
          { ...row, permissionScope: cloneScope(row.permissionScope) },
        ]),
      ),
      claims: new Map(
        [...claims.entries()].map(([id, row]) => [
          id,
          { ...row, metadata: { ...row.metadata } },
        ]),
      ),
      claimsByHash: new Map(claimsByHash),
      sessionAthlete: new Map(sessionAthlete),
      audits: audits.map((row) => ({ ...row, metadata: { ...row.metadata } })),
      profiles: new Set(profiles),
      acknowledgements: acknowledgements.map((row) => ({ ...row })),
    };
  }

  function restoreState(snap: ReturnType<typeof snapshotState>) {
    users.clear();
    for (const [id, row] of snap.users) users.set(id, row);
    usersBySubject.clear();
    for (const [k, v] of snap.usersBySubject) usersBySubject.set(k, v);
    athletes.clear();
    for (const [id, row] of snap.athletes) athletes.set(id, row);
    relationships.clear();
    for (const [id, row] of snap.relationships) relationships.set(id, row);
    claims.clear();
    for (const [id, row] of snap.claims) claims.set(id, row);
    claimsByHash.clear();
    for (const [k, v] of snap.claimsByHash) claimsByHash.set(k, v);
    sessionAthlete.clear();
    for (const [k, v] of snap.sessionAthlete) sessionAthlete.set(k, v);
    audits.length = 0;
    audits.push(...snap.audits);
    profiles.clear();
    for (const id of snap.profiles) profiles.add(id);
    acknowledgements.length = 0;
    acknowledgements.push(...snap.acknowledgements);
  }

  const store: OwnershipStore = {
    async findUserById(id) {
      return users.get(id) ?? null;
    },
    async findUserByClerkSubject(subject) {
      const id = usersBySubject.get(subject);
      return id ? (users.get(id) ?? null) : null;
    },
    async findUserByEmail(email) {
      const needle = email.trim().toLowerCase();
      for (const row of users.values()) {
        if (row.email.toLowerCase() === needle) return { ...row };
      }
      return null;
    },
    async insertUser(input) {
      const clerkSubject = input.clerkSubject?.trim() || null;
      if (clerkSubject && usersBySubject.has(clerkSubject)) {
        throw new Error("unique_clerk_subject");
      }
      const emailKey = input.email.trim().toLowerCase();
      for (const row of users.values()) {
        if (row.email.toLowerCase() === emailKey) {
          throw new Error("unique_email");
        }
      }
      const now = new Date();
      const row: InternalUserRecord = {
        id: randomUUID(),
        email: input.email,
        fullName: input.fullName,
        role: input.role ?? "athlete",
        clerkSubject,
        accountStatus: "active",
        activeAthleteId: null,
        createdAt: now,
        updatedAt: now,
      };
      users.set(row.id, row);
      if (clerkSubject) usersBySubject.set(clerkSubject, row.id);
      return { ...row };
    },
    async linkClerkSubject(id, clerkSubject) {
      const existing = users.get(id);
      if (!existing) throw new Error("user_not_found");
      if (existing.clerkSubject && existing.clerkSubject !== clerkSubject) {
        throw new Error("unique_clerk_subject");
      }
      const next = {
        ...existing,
        clerkSubject,
        updatedAt: new Date(),
      };
      users.set(id, next);
      usersBySubject.set(clerkSubject, id);
      return { ...next };
    },
    async updateUserProfile(id, patch) {
      const existing = users.get(id);
      if (!existing) throw new Error("user_not_found");
      const next = {
        ...existing,
        email: patch.email ?? existing.email,
        fullName: patch.fullName ?? existing.fullName,
        updatedAt: new Date(),
      };
      users.set(id, next);
      return { ...next };
    },
    async setAccountStatus(id, status) {
      const existing = users.get(id);
      if (!existing) throw new Error("user_not_found");
      const next = { ...existing, accountStatus: status, updatedAt: new Date() };
      users.set(id, next);
      return { ...next };
    },
    async findAthleteById(id) {
      return athletes.get(id) ?? null;
    },
    async insertAthlete(input: CreateAthleteInput) {
      const now = new Date();
      const row: AthleteRecord = {
        id: randomUUID(),
        userId: input.userId,
        displayName: input.displayName,
        gradYear: input.gradYear,
        classification: input.classification ?? "adult",
        primarySport: explicitStoredSport(input.primarySport) ?? "",
        positionCode: input.positionCode ?? null,
        homeState: input.homeState ?? null,
        createdAt: now,
        updatedAt: now,
      };
      athletes.set(row.id, row);
      return { ...row };
    },
    async updateAthlete(id, patch) {
      const existing = athletes.get(id);
      if (!existing) throw new Error("athlete_not_found");
      const next: AthleteRecord = {
        ...existing,
        displayName: patch.displayName ?? existing.displayName,
        gradYear: patch.gradYear ?? existing.gradYear,
        classification: patch.classification ?? existing.classification,
        primarySport: patch.primarySport ?? existing.primarySport,
        positionCode:
          patch.positionCode !== undefined
            ? patch.positionCode
            : existing.positionCode,
        homeState:
          patch.homeState !== undefined ? patch.homeState : existing.homeState,
        updatedAt: new Date(),
      };
      athletes.set(id, next);
      return { ...next };
    },
    async updateRecruitingSessionAthleteId(sessionId, athleteId) {
      sessionAthlete.set(sessionId, athleteId);
      return true;
    },
    async findRecruitingSessionAthleteId(sessionId) {
      return sessionAthlete.get(sessionId) ?? null;
    },
    async findActiveRelationship(userId, athleteId) {
      for (const rel of relationships.values()) {
        if (
          rel.userId === userId &&
          rel.athleteId === athleteId &&
          rel.status === "active"
        ) {
          return { ...rel, permissionScope: cloneScope(rel.permissionScope) };
        }
      }
      return null;
    },
    async listActiveRelationshipsForUser(userId) {
      return [...relationships.values()]
        .filter((r) => r.userId === userId && r.status === "active")
        .map((r) => ({
          ...r,
          permissionScope: cloneScope(r.permissionScope),
        }));
    },
    async insertRelationship(input: CreateRelationshipInput) {
      const row: AthleteUserRelationshipRow = {
        id: randomUUID(),
        athleteId: input.athleteId,
        userId: input.userId,
        relationshipType: input.relationshipType,
        permissionScope: cloneScope(input.permissionScope),
        status: input.status,
        createdAt: new Date(),
        acceptedAt: input.acceptedAt ?? (input.status === "active" ? new Date() : null),
        revokedAt: null,
        createdByUserId: input.createdByUserId ?? null,
      };
      relationships.set(row.id, row);
      return {
        ...row,
        permissionScope: cloneScope(row.permissionScope),
      };
    },
    async revokeRelationship(id, revokedAt = new Date()) {
      const existing = relationships.get(id);
      if (!existing) return null;
      const next = {
        ...existing,
        status: "revoked" as const,
        revokedAt,
      };
      relationships.set(id, next);
      return { ...next, permissionScope: cloneScope(next.permissionScope) };
    },
    async insertClaim(input: CreateClaimInput) {
      const row: AnonymousAthleteClaimRow = {
        id: randomUUID(),
        claimTokenHash: input.claimTokenHash,
        recruitingSessionId: input.recruitingSessionId,
        anonymousAthleteKey: input.anonymousAthleteKey,
        athleteId: null,
        userId: null,
        status: "open",
        createdAt: new Date(),
        expiresAt: input.expiresAt,
        claimedAt: null,
        invalidatedAt: null,
        metadata: input.metadata ?? {},
      };
      claims.set(row.id, row);
      claimsByHash.set(row.claimTokenHash, row.id);
      return { ...row, metadata: { ...row.metadata } };
    },
    async findClaimByTokenHash(claimTokenHash) {
      const id = claimsByHash.get(claimTokenHash);
      if (!id) return null;
      const row = claims.get(id);
      return row ? { ...row, metadata: { ...row.metadata } } : null;
    },
    async findOpenClaimBySessionId(sessionId) {
      for (const row of claims.values()) {
        if (row.recruitingSessionId === sessionId && row.status === "open") {
          return { ...row, metadata: { ...row.metadata } };
        }
      }
      return null;
    },
    async findClaimedBySessionId(sessionId) {
      for (const row of claims.values()) {
        if (row.recruitingSessionId === sessionId && row.status === "claimed") {
          return { ...row, metadata: { ...row.metadata } };
        }
      }
      return null;
    },
    async markClaimClaimed(input) {
      const existing = claims.get(input.claimId);
      if (!existing || existing.status !== "open") return null;
      const next: AnonymousAthleteClaimRow = {
        ...existing,
        status: "claimed",
        userId: input.userId,
        athleteId: input.athleteId,
        claimedAt: input.claimedAt,
      };
      claims.set(input.claimId, next);
      return { ...next, metadata: { ...next.metadata } };
    },
    async markClaimInvalidated(claimId, invalidatedAt = new Date()) {
      const existing = claims.get(claimId);
      if (!existing) return null;
      const next: AnonymousAthleteClaimRow = {
        ...existing,
        status: "invalidated",
        invalidatedAt,
      };
      claims.set(claimId, next);
      return { ...next, metadata: { ...next.metadata } };
    },
    async insertAudit(input) {
      const row: OwnershipAuditRecord = {
        id: randomUUID(),
        action: input.action as OwnershipAuditAction,
        actorUserId: input.actorUserId ?? null,
        athleteId: input.athleteId ?? null,
        entityType: input.entityType,
        entityId: input.entityId,
        summary: input.summary ?? null,
        metadata: input.metadata ?? {},
        createdAt: new Date(),
      };
      audits.push(row);
      return { ...row, metadata: { ...row.metadata } };
    },
    async setActiveAthleteId(userId, athleteId) {
      const existing = users.get(userId);
      if (!existing) throw new Error("user_not_found");
      users.set(userId, {
        ...existing,
        activeAthleteId: athleteId,
        updatedAt: new Date(),
      });
    },
    async ensureAthleteProfile(athleteId) {
      if (!athletes.has(athleteId)) throw new Error("athlete_not_found");
      profiles.add(athleteId);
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
        const existing = acknowledgements.find(
          (row) =>
            row.userId === input.userId &&
            row.documentType === documentType &&
            row.version === version,
        );
        if (existing) {
          results.push({ ...existing });
          continue;
        }
        const row: PolicyAcknowledgementRecord = {
          id: randomUUID(),
          userId: input.userId,
          athleteId: input.athleteId,
          documentType,
          version,
          acceptedAt,
        };
        acknowledgements.push(row);
        results.push({ ...row });
      }
      return results;
    },
    async listPolicyAcknowledgementsForUser(userId) {
      return acknowledgements
        .filter((row) => row.userId === userId)
        .map((row) => ({ ...row }));
    },
    async runInTransaction(fn) {
      const snap = snapshotState();
      try {
        return await fn(store);
      } catch (err) {
        restoreState(snap);
        throw err;
      }
    },
  };

  return store;
}

export function hashClaimToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function generateClaimToken(): string {
  return randomBytes(32).toString("base64url");
}

export function redactOwnershipAuditMetadata(
  metadata: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!metadata) return {};
  const blocked = new Set([
    "token",
    "claimToken",
    "rawToken",
    "clerkToken",
    "secret",
    "password",
    "email",
    "phone",
    "subject",
    "clerkSubject",
    "authorization",
  ]);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (blocked.has(key) || /token|secret|password|subject/i.test(key)) {
      out[key] = "[redacted]";
      continue;
    }
    out[key] = value;
  }
  return out;
}
