import "server-only";

import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { defaultScopeForRelationship } from "./permission-scopes";
import { redactOwnershipAuditMetadata } from "./ownership-memory-store";
import type { OwnershipStore } from "./ownership-types";
import {
  AccountDisabledError,
  OwnershipAuthorizationError,
  assertNotDemoAthleteOwnership,
  requireCurrentInternalUser,
} from "./internal-user";
import { AuthenticationRequiredError } from "./identity";

export type CreateOwnedAthleteProfileInput = {
  displayName: string;
  gradYear: number;
  /** Preview beta: only adult self-registration is supported. */
  relationshipIntent: "athlete_self";
  primarySport?: string;
  footballPosition?: string | null;
  state?: string | null;
  classification: "adult";
  legalAcknowledged: boolean;
  privacyVersion: string;
  termsVersion: string;
};

export type CreateOwnedAthleteProfileResult = {
  athleteId: string;
  relationshipId: string;
  userId: string;
  alreadyOwned: boolean;
};

function normalizeDisplayName(raw: string): string {
  return raw.trim().slice(0, 120);
}

function normalizeGradYear(raw: number): number {
  const year = Math.trunc(raw);
  const current = new Date().getUTCFullYear();
  if (!Number.isFinite(year) || year < current - 1 || year > current + 10) {
    return current + 1;
  }
  return year;
}

/**
 * Idempotent adult athlete self-registration.
 * Reuses internal-user + athlete + athlete_self relationship conventions.
 * Never creates guardian as athlete_self. Never uses DEMO_ATHLETE_ID.
 */
export async function createOwnedAthleteProfile(
  store: OwnershipStore,
  input: CreateOwnedAthleteProfileInput,
): Promise<CreateOwnedAthleteProfileResult> {
  if (input.relationshipIntent !== "athlete_self") {
    throw new OwnershipAuthorizationError(
      "Parent or guardian onboarding is not available in this preview path.",
    );
  }
  if (input.classification !== "adult") {
    throw new OwnershipAuthorizationError(
      "This preview path supports adult athlete self-registration only.",
    );
  }
  if (!input.legalAcknowledged) {
    throw new OwnershipAuthorizationError(
      "Privacy and Terms acknowledgement is required.",
    );
  }

  const user = await requireCurrentInternalUser(store);
  const existing = await store.listActiveRelationshipsForUser(user.id);
  const self = existing.find((r) => r.relationshipType === "athlete_self");
  if (self) {
    assertNotDemoAthleteOwnership(self.athleteId);
    if (self.athleteId === DEMO_ATHLETE_ID) {
      throw new OwnershipAuthorizationError();
    }
    return {
      athleteId: self.athleteId,
      relationshipId: self.id,
      userId: user.id,
      alreadyOwned: true,
    };
  }

  const displayName =
    normalizeDisplayName(input.displayName) ||
    user.fullName?.trim() ||
    "Athlete";
  const gradYear = normalizeGradYear(input.gradYear);
  const permissionScope = defaultScopeForRelationship("athlete_self");

  const run = store.runInTransaction
    ? store.runInTransaction.bind(store)
    : async <T>(fn: (tx: OwnershipStore) => Promise<T>) => fn(store);

  return run(async (tx) => {
    // Re-check inside transaction / second attempt for concurrent submits.
    const again = await tx.listActiveRelationshipsForUser(user.id);
    const existingSelf = again.find((r) => r.relationshipType === "athlete_self");
    if (existingSelf) {
      assertNotDemoAthleteOwnership(existingSelf.athleteId);
      return {
        athleteId: existingSelf.athleteId,
        relationshipId: existingSelf.id,
        userId: user.id,
        alreadyOwned: true,
      };
    }

    const athlete = await tx.insertAthlete({
      userId: user.id,
      displayName,
      gradYear,
    });
    assertNotDemoAthleteOwnership(athlete.id);
    if (athlete.id === DEMO_ATHLETE_ID) {
      throw new OwnershipAuthorizationError();
    }

    const relationship = await tx.insertRelationship({
      athleteId: athlete.id,
      userId: user.id,
      relationshipType: "athlete_self",
      permissionScope,
      status: "active",
      createdByUserId: user.id,
      acceptedAt: new Date(),
    });

    await tx.insertAudit({
      action: "athlete_ownership_created",
      actorUserId: user.id,
      athleteId: athlete.id,
      entityType: "athlete_user_relationship",
      entityId: relationship.id,
      summary: "athlete_self ownership created via setup",
      metadata: redactOwnershipAuditMetadata({
        relationshipType: "athlete_self",
        source: "participant_setup",
        primarySport: input.primarySport ?? null,
        footballPosition: input.footballPosition ?? null,
        state: input.state ?? null,
        privacyVersion: input.privacyVersion,
        termsVersion: input.termsVersion,
      }),
    });
    await tx.insertAudit({
      action: "relationship_granted",
      actorUserId: user.id,
      athleteId: athlete.id,
      entityType: "athlete_user_relationship",
      entityId: relationship.id,
      summary: "athlete_self granted via setup",
      metadata: redactOwnershipAuditMetadata({
        relationshipType: "athlete_self",
        source: "participant_setup",
      }),
    });

    return {
      athleteId: athlete.id,
      relationshipId: relationship.id,
      userId: user.id,
      alreadyOwned: false,
    };
  });
}

export function isSetupAuthError(err: unknown): boolean {
  return (
    err instanceof AuthenticationRequiredError ||
    err instanceof AccountDisabledError
  );
}
