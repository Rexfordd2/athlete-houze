import "server-only";

import { redirect } from "next/navigation";
import {
  getOwnershipStore,
  getOrCreateAuthenticatedUser,
  OwnershipAuthorizationError,
  resolveOwnedAthleteAccessForSession,
  requireAthleteReadAccess,
  type AthleteAccessContext,
} from "@/lib/auth";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import { AccountDisabledError } from "@/lib/auth/internal-user";

/**
 * Resolve the signed-in user's primary owned athlete (athlete_self), if any.
 * Never falls back to DEMO_ATHLETE_ID.
 */
export async function resolvePrimaryOwnedAthleteId(): Promise<string | null> {
  const store = getOwnershipStore();
  try {
    const user = await getOrCreateAuthenticatedUser(store);
    const relationships = await store.listActiveRelationshipsForUser(user.id);
    const self = relationships.find((r) => r.relationshipType === "athlete_self");
    return self?.athleteId ?? relationships[0]?.athleteId ?? null;
  } catch (err) {
    if (
      err instanceof AuthenticationRequiredError ||
      err instanceof AccountDisabledError
    ) {
      return null;
    }
    throw err;
  }
}

export async function requirePrimaryOwnedAthleteRead(
  resource = "journey",
): Promise<AthleteAccessContext & { athleteId: string }> {
  const athleteId = await resolvePrimaryOwnedAthleteId();
  if (!athleteId) {
    throw new OwnershipAuthorizationError();
  }
  const access = await requireAthleteReadAccess(
    getOwnershipStore(),
    athleteId,
    resource,
  );
  return { ...access, athleteId };
}

/** Page helper — redirect to sign-in or honest empty setup state. */
export async function requirePageAthleteAccess(opts?: {
  resource?: string;
  signInRedirect?: string;
  setupPath?: string;
}): Promise<AthleteAccessContext & { athleteId: string }> {
  const store = getOwnershipStore();
  try {
    await getOrCreateAuthenticatedUser(store);
  } catch (err) {
    if (
      err instanceof AuthenticationRequiredError ||
      err instanceof AccountDisabledError
    ) {
      redirect(opts?.signInRedirect ?? "/sign-in");
    }
    throw err;
  }

  const athleteId = await resolvePrimaryOwnedAthleteId();
  if (!athleteId) {
    redirect(opts?.setupPath ?? "/dashboard/setup");
  }

  try {
    const access = await requireAthleteReadAccess(
      store,
      athleteId,
      opts?.resource ?? "journey",
    );
    return { ...access, athleteId };
  } catch (err) {
    if (err instanceof OwnershipAuthorizationError) {
      redirect(opts?.setupPath ?? "/dashboard/setup");
    }
    throw err;
  }
}

export async function requirePageSessionAccess(sessionId: string): Promise<{
  athleteId: string;
  userId: string;
}> {
  const store = getOwnershipStore();
  try {
    const user = await getOrCreateAuthenticatedUser(store);
    const resolved = await resolveOwnedAthleteAccessForSession(
      store,
      sessionId,
      user.id,
    );
    if (!resolved) {
      redirect("/dashboard/setup");
    }
    await requireAthleteReadAccess(store, resolved.athleteId, "recruiting_board", {
      user,
      relationship: resolved.relationship,
    });
    return { athleteId: resolved.athleteId, userId: user.id };
  } catch (err) {
    if (
      err instanceof AuthenticationRequiredError ||
      err instanceof AccountDisabledError
    ) {
      redirect("/sign-in");
    }
    if (err instanceof OwnershipAuthorizationError) {
      redirect("/dashboard/setup");
    }
    throw err;
  }
}
