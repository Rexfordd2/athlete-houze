import "server-only";

import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  canReadAthleteResource,
  canWriteAthleteResource,
} from "./athlete-authorization";
import { pickLinkedRelationship } from "./active-athlete-context";
import { getCurrentInternalUser } from "./internal-user";
import { isOwnedAthleteUuid } from "./owned-athlete-id";
import { getOwnershipStore } from "./ownership-store";

export type AuthenticatedBoardOwner = {
  userId: string;
  athleteId: string;
};

/**
 * Resolve the signed-in user's authorized recruiting-board athlete: the
 * active athlete when the user still holds it, by the same rule as the
 * active-athlete context.
 * Does not create athletes or relationships (legal / guardian fail-closed).
 * Returns null for anonymous callers or users without an owned athlete.
 */
export async function resolveAuthenticatedBoardOwner(): Promise<AuthenticatedBoardOwner | null> {
  const store = getOwnershipStore();
  const user = await getCurrentInternalUser(store);
  if (!user) return null;

  const relationships = await store.listActiveRelationshipsForUser(user.id);
  const relationship = pickLinkedRelationship(relationships, user.activeAthleteId);
  if (!relationship) return null;
  if (!isOwnedAthleteUuid(relationship.athleteId)) return null;
  if (relationship.athleteId === DEMO_ATHLETE_ID) return null;
  if (!canReadAthleteResource(relationship, "recruiting_board")) return null;
  if (!canWriteAthleteResource(relationship, "recruiting_board")) return null;

  return { userId: user.id, athleteId: relationship.athleteId };
}
