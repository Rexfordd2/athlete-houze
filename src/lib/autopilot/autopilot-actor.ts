import { sql, type SQL } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import type { AthleteAccessContext } from "@/lib/auth/athlete-authorization";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";

/**
 * The caller an Autopilot mutation runs for, captured from the relationship
 * that passed the server-side authorization check.
 *
 * Mutations never trust that check alone: every write repeats it inside the
 * same statement (or under a row lock), so a relationship revoked, replaced by
 * a role change, or a user disabled between the check and the write stops the
 * write. Role changes revoke the old relationship and insert a new one, so
 * pinning the relationship id also pins the role and scope that were checked.
 */
export type AutopilotActor = {
  userId: string;
  athleteId: string;
  relationshipId: string;
};

export function autopilotActorFromAccess(access: AthleteAccessContext): AutopilotActor {
  return {
    userId: access.user.id,
    athleteId: access.relationship.athleteId,
    relationshipId: access.relationship.id,
  };
}

function activeRelationshipPredicate(actor: AutopilotActor): SQL {
  return sql`aur.id = ${actor.relationshipId}::uuid
    and aur.user_id = ${actor.userId}::uuid
    and aur.athlete_id = ${actor.athleteId}::uuid
    and aur.status = 'active'
    and aur.revoked_at is null
    and exists (
      select 1 from users u
      where u.id = aur.user_id and u.account_status = 'active'
    )`;
}

/** SQL condition that holds only while the actor's checked relationship is still active. */
export function actorStillAuthorized(actor: AutopilotActor): SQL {
  return sql`exists (
    select 1 from athlete_user_relationships aur
    where ${activeRelationshipPredicate(actor)}
  )`;
}

/**
 * Inside a transaction, hold a share lock on the actor's relationship so a
 * concurrent revocation waits for this mutation to commit, or wins first and
 * makes this call fail. Throws the existence-hiding ownership error when the
 * relationship is no longer active.
 */
export async function lockActorRelationship(
  tx: DbExecutor,
  actor: AutopilotActor,
): Promise<void> {
  const result = await tx.execute(sql`
    select aur.id from athlete_user_relationships aur
    where ${activeRelationshipPredicate(actor)}
    for share of aur
  `);
  const rows = Array.isArray(result)
    ? result
    : ((result as { rows?: unknown[] }).rows ?? []);
  if (rows.length === 0) throw new OwnershipAuthorizationError();
}
