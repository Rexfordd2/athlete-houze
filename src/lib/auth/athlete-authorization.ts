import "server-only";

import type { AthleteRelationshipType } from "@/db/schema";
import { assertOperatorCredentialPresented } from "@/lib/dev/mvp-guards";
import { hasValidOperatorSession } from "@/lib/dev/operator-session";
import {
  AccountDisabledError,
  OwnershipAuthorizationError,
  assertNotDemoAthleteOwnership,
  requireCurrentInternalUser,
} from "./internal-user";
import { isOwnedAthleteUuid } from "./owned-athlete-id";
import {
  GUARDIAN_FORBIDDEN_WRITE_RESOURCES,
  SUPPORT_FORBIDDEN_READ_RESOURCES,
  intersectScopes,
  RELATIONSHIP_PERMISSION_CEILINGS,
} from "./permission-scopes";
import type {
  InternalUserRecord,
  OwnershipStore,
  PermissionScopeBundle,
} from "./ownership-types";
import type { AthleteUserRelationshipRow } from "@/db/schema";
import { redactOwnershipAuditMetadata } from "./ownership-memory-store";
import { AuthenticationRequiredError } from "./identity";

export type AthleteAccessContext = {
  user: InternalUserRecord;
  relationship: AthleteUserRelationshipRow;
  effectiveScope: PermissionScopeBundle;
};

/**
 * Record an unauthorized athlete access attempt without blocking the denial.
 *
 * `ownership_audit_events.athlete_id` FKs to `athletes.id`. Requested IDs for
 * nonexistent athletes must not be written to that column or the audit insert
 * fails and previously leaked as HTTP 500 on private APIs. The requested
 * identifier is retained only on the text `entity_id` column. Audit write
 * failures are swallowed so denial always remains existence-hiding 404.
 */
async function auditUnauthorized(
  store: OwnershipStore,
  input: {
    actorUserId?: string | null;
    athleteId?: string | null;
    category: string;
  },
) {
  try {
    await store.insertAudit({
      action: "unauthorized_access_attempt",
      actorUserId: input.actorUserId ?? null,
      // Never set the athletes FK from an unverified request id.
      athleteId: null,
      entityType: "authorization",
      entityId: input.athleteId ?? "unknown",
      summary: "Unauthorized athlete access attempt",
      metadata: redactOwnershipAuditMetadata({ category: input.category }),
    });
  } catch {
    // Denial must not depend on audit durability.
  }
}

export async function getAthleteRelationship(
  store: OwnershipStore,
  userId: string,
  athleteId: string,
): Promise<AthleteUserRelationshipRow | null> {
  return store.findActiveRelationship(userId, athleteId);
}

function effectiveScopeFor(
  relationship: AthleteUserRelationshipRow,
): PermissionScopeBundle {
  const ceiling =
    RELATIONSHIP_PERMISSION_CEILINGS[relationship.relationshipType];
  return intersectScopes(relationship.permissionScope, ceiling);
}

export function canReadAthleteResource(
  relationship: AthleteUserRelationshipRow | null,
  resource: string,
): boolean {
  if (!relationship || relationship.status !== "active") return false;
  if (relationship.revokedAt) return false;
  const scope = effectiveScopeFor(relationship);
  if (
    (relationship.relationshipType === "coach" ||
      relationship.relationshipType === "trainer") &&
    SUPPORT_FORBIDDEN_READ_RESOURCES.has(resource)
  ) {
    return false;
  }
  return scope.read.includes(resource);
}

export function canWriteAthleteResource(
  relationship: AthleteUserRelationshipRow | null,
  resource: string,
): boolean {
  if (!relationship || relationship.status !== "active") return false;
  if (relationship.revokedAt) return false;
  if (
    relationship.relationshipType === "guardian" &&
    GUARDIAN_FORBIDDEN_WRITE_RESOURCES.has(resource)
  ) {
    return false;
  }
  const scope = effectiveScopeFor(relationship);
  return scope.write.includes(resource);
}

export type RelationshipAccessReuse = {
  /** Already-resolved internal user — skips a second Clerk/DB lookup. */
  user?: InternalUserRecord;
  /** Already-loaded active relationship — skips a second relationship SELECT. */
  relationship?: AthleteUserRelationshipRow;
};

async function requireRelationshipAccess(
  store: OwnershipStore,
  athleteId: string,
  opts: {
    mode: "read" | "write";
    resource: string;
    allowedTypes?: AthleteRelationshipType[];
    reuse?: RelationshipAccessReuse;
  },
): Promise<AthleteAccessContext> {
  assertNotDemoAthleteOwnership(athleteId);

  // Reject malformed selectors before any UUID-typed query so Postgres cast
  // failures cannot surface as uncontrolled 500s on private APIs.
  if (!isOwnedAthleteUuid(athleteId)) {
    await auditUnauthorized(store, {
      athleteId,
      category: "invalid_athlete_id",
    });
    throw new OwnershipAuthorizationError();
  }

  let user: InternalUserRecord;
  if (opts.reuse?.user) {
    user = opts.reuse.user;
    if (user.accountStatus === "disabled") {
      await auditUnauthorized(store, {
        athleteId,
        category: "disabled_account",
      });
      throw new OwnershipAuthorizationError();
    }
  } else {
    try {
      user = await requireCurrentInternalUser(store);
    } catch (err) {
      if (err instanceof AuthenticationRequiredError) {
        await auditUnauthorized(store, {
          athleteId,
          category: "unauthenticated",
        });
        throw new OwnershipAuthorizationError();
      }
      if (err instanceof AccountDisabledError) {
        await auditUnauthorized(store, {
          athleteId,
          category: "disabled_account",
        });
        throw new OwnershipAuthorizationError();
      }
      throw err;
    }
  }

  const relationship =
    opts.reuse?.relationship &&
    opts.reuse.relationship.userId === user.id &&
    opts.reuse.relationship.athleteId === athleteId &&
    opts.reuse.relationship.status === "active"
      ? opts.reuse.relationship
      : await getAthleteRelationship(store, user.id, athleteId);
  if (!relationship) {
    await auditUnauthorized(store, {
      actorUserId: user.id,
      athleteId,
      category: "no_relationship",
    });
    throw new OwnershipAuthorizationError();
  }

  if (
    opts.allowedTypes &&
    !opts.allowedTypes.includes(relationship.relationshipType)
  ) {
    await auditUnauthorized(store, {
      actorUserId: user.id,
      athleteId,
      category: "role_denied",
    });
    throw new OwnershipAuthorizationError();
  }

  const allowed =
    opts.mode === "read"
      ? canReadAthleteResource(relationship, opts.resource)
      : canWriteAthleteResource(relationship, opts.resource);

  if (!allowed) {
    await auditUnauthorized(store, {
      actorUserId: user.id,
      athleteId,
      category: opts.mode === "read" ? "read_denied" : "write_denied",
    });
    throw new OwnershipAuthorizationError();
  }

  return {
    user,
    relationship,
    effectiveScope: effectiveScopeFor(relationship),
  };
}

export async function requireAthleteReadAccess(
  store: OwnershipStore,
  athleteId: string,
  resource = "recruiting_board",
  reuse?: RelationshipAccessReuse,
): Promise<AthleteAccessContext> {
  return requireRelationshipAccess(store, athleteId, {
    mode: "read",
    resource,
    reuse,
  });
}

export async function requireAthleteWriteAccess(
  store: OwnershipStore,
  athleteId: string,
  resource = "recruiting_board",
  reuse?: RelationshipAccessReuse,
): Promise<AthleteAccessContext> {
  return requireRelationshipAccess(store, athleteId, {
    mode: "write",
    resource,
    reuse,
  });
}

export async function requireAthleteOwnerOrGuardian(
  store: OwnershipStore,
  athleteId: string,
  resource = "recruiting_board",
): Promise<AthleteAccessContext> {
  return requireRelationshipAccess(store, athleteId, {
    mode: "write",
    resource,
    allowedTypes: ["athlete_self", "guardian"],
  });
}

export async function requireSupportRole(
  store: OwnershipStore,
  athleteId: string,
  allowedRoles: AthleteRelationshipType[],
  resource = "support_team",
): Promise<AthleteAccessContext> {
  return requireRelationshipAccess(store, athleteId, {
    mode: "read",
    resource,
    allowedTypes: allowedRoles,
  });
}

/**
 * Operator requires Clerk authentication plus a valid operator credential.
 * ENABLE_OPERATOR_UI=true is not sufficient. Holding a user record alone is
 * insufficient.
 */
export async function requireAuthenticatedOperator(
  store: OwnershipStore,
  opts?: { token?: string | null; headerToken?: string | null },
): Promise<InternalUserRecord> {
  const user = await requireCurrentInternalUser(store);
  const subject = user.clerkSubject?.trim() ?? "";
  if (subject && (await hasValidOperatorSession(subject))) {
    return user;
  }
  try {
    assertOperatorCredentialPresented({
      token: opts?.token ?? undefined,
      headerToken: opts?.headerToken ?? undefined,
    });
  } catch {
    await auditUnauthorized(store, {
      actorUserId: user.id,
      category: "operator_gate_denied",
    });
    throw new OwnershipAuthorizationError();
  }
  return user;
}
