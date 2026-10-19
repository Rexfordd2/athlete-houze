import "server-only";

import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { defaultScopeForRelationship } from "./permission-scopes";
import { redactOwnershipAuditMetadata } from "./ownership-memory-store";
import type {
  OwnershipStore,
  PolicyAcknowledgementRecord,
} from "./ownership-types";
import {
  AccountDisabledError,
  OwnershipAuthorizationError,
  assertNotDemoAthleteOwnership,
  requireCurrentInternalUser,
} from "./internal-user";
import { AuthenticationRequiredError } from "./identity";
import { isPlaceholderPolicyVersion } from "@/lib/privacy/legal-documents";
import { explicitStoredSport } from "@/lib/athlete-houze/customer-sports";
import {
  evaluateCanonicalSetupSafeguards,
  positionsForSport,
  type PrimarySport,
  type RelationshipIntent,
  type SetupClassification,
} from "./canonical-setup-schema";

export type CreateOwnedAthleteProfileInput = {
  displayName?: string;
  gradYear?: number;
  relationshipIntent?: RelationshipIntent;
  primarySport?: PrimarySport | string;
  footballPosition?: string | null;
  position?: string | null;
  state?: string | null;
  classification?: SetupClassification;
  guardianAcknowledged?: boolean;
  legalAcknowledged?: boolean;
  privacyVersion: string;
  termsVersion: string;
  /** When true, skip intake field writes and only record policy versions. */
  consentUpdateOnly?: boolean;
  /**
   * Guardian-only: create another guardian-owned athlete instead of editing
   * the athlete already linked to this account.
   */
  addAnotherAthlete?: boolean;
};

/** One family account manages a bounded number of athletes. */
export const MAX_GUARDIAN_ATHLETES = 8;

export type AcceptedPolicyVersion = {
  documentType: "privacy" | "terms";
  version: string;
  acceptedAt: string;
};

export type CreateOwnedAthleteProfileResult = {
  athleteId: string;
  relationshipId: string;
  userId: string;
  alreadyOwned: boolean;
  activeAthleteId: string;
  acceptedPolicies: AcceptedPolicyVersion[];
};

export function normalizeDisplayName(raw: string): string {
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

function toAcceptedPolicies(
  rows: PolicyAcknowledgementRecord[],
): AcceptedPolicyVersion[] {
  return rows.map((row) => ({
    documentType: row.documentType,
    version: row.version,
    acceptedAt: row.acceptedAt.toISOString(),
  }));
}

async function bindOwnedAthleteContext(
  tx: OwnershipStore,
  input: {
    userId: string;
    athleteId: string;
    relationshipId: string;
    alreadyOwned: boolean;
    displayName?: string;
    gradYear?: number;
    classification?: SetupClassification;
    primarySport?: string;
    positionCode?: string | null;
    homeState?: string | null;
    privacyVersion: string;
    termsVersion: string;
    consentUpdateOnly?: boolean;
    recordAcknowledgements?: boolean;
  },
): Promise<CreateOwnedAthleteProfileResult> {
  if (!input.consentUpdateOnly) {
    await tx.updateAthlete(input.athleteId, {
      ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
      ...(input.gradYear !== undefined ? { gradYear: input.gradYear } : {}),
      ...(input.classification !== undefined
        ? { classification: input.classification }
        : {}),
      ...(input.primarySport !== undefined
        ? { primarySport: input.primarySport }
        : {}),
      ...(input.positionCode !== undefined
        ? { positionCode: input.positionCode }
        : {}),
      ...(input.homeState !== undefined ? { homeState: input.homeState } : {}),
    });
  }
  await tx.ensureAthleteProfile(input.athleteId);
  await tx.setActiveAthleteId(input.userId, input.athleteId);

  const privacyVersion = input.privacyVersion.trim();
  const termsVersion = input.termsVersion.trim();
  const recordAcknowledgements = input.recordAcknowledgements !== false;

  let acknowledgements: PolicyAcknowledgementRecord[] = [];
  if (recordAcknowledgements) {
    if (
      isPlaceholderPolicyVersion(privacyVersion) ||
      isPlaceholderPolicyVersion(termsVersion)
    ) {
      throw new OwnershipAuthorizationError(
        "Placeholder Privacy or Terms versions cannot be recorded as approved.",
      );
    }
    if (privacyVersion && termsVersion) {
      acknowledgements = await tx.insertPolicyAcknowledgements({
        userId: input.userId,
        athleteId: input.athleteId,
        source: "participant_setup",
        privacyVersion,
        termsVersion,
        acceptedAt: new Date(),
      });
    }
  }

  return {
    athleteId: input.athleteId,
    relationshipId: input.relationshipId,
    userId: input.userId,
    alreadyOwned: input.alreadyOwned,
    activeAthleteId: input.athleteId,
    acceptedPolicies: toAcceptedPolicies(acknowledgements),
  };
}

/**
 * The canonical `athletes` patch for a set of Setup fields.
 *
 * Exported so post-setup identity editing normalizes exactly the same way
 * Setup does — same sport/position coupling, same grad-year clamp, same
 * uppercase state code — instead of growing a second interpretation of the
 * same fields.
 */
export function canonicalAthleteIdentityPatch(
  input: CreateOwnedAthleteProfileInput,
  displayName: string,
  existingSport?: string | null,
) {
  return profilePatchFromInput(input, displayName, existingSport);
}

function profilePatchFromInput(
  input: CreateOwnedAthleteProfileInput,
  displayName: string,
  existingSport?: string | null,
) {
  const primarySport =
    explicitStoredSport(input.primarySport) ?? explicitStoredSport(existingSport);
  if (!primarySport) {
    throw new Error("Choose your sport.");
  }
  const rawPosition = (input.position ?? input.footballPosition)?.trim().toUpperCase() || null;
  const positionCode =
    rawPosition && positionsForSport(primarySport).some((row) => row.value === rawPosition)
      ? rawPosition
      : null;
  return {
    displayName,
    gradYear: normalizeGradYear(input.gradYear ?? new Date().getUTCFullYear() + 1),
    classification: input.classification ?? "adult",
    primarySport,
    positionCode,
    homeState: input.state?.trim().toUpperCase() || null,
  };
}

function findLinkedRelationship(
  existing: Awaited<ReturnType<OwnershipStore["listActiveRelationshipsForUser"]>>,
  activeAthleteId?: string | null,
) {
  if (activeAthleteId) {
    const active = existing.find(
      (r) =>
        r.athleteId === activeAthleteId &&
        (r.relationshipType === "athlete_self" ||
          r.relationshipType === "guardian"),
    );
    if (active) return active;
  }
  return (
    existing.find((r) => r.relationshipType === "athlete_self") ??
    existing.find((r) => r.relationshipType === "guardian") ??
    null
  );
}

function findSupportMemberRelationship(
  existing: Awaited<ReturnType<OwnershipStore["listActiveRelationshipsForUser"]>>,
  activeAthleteId?: string | null,
) {
  const members = existing.filter(
    (r) => r.relationshipType === "coach" || r.relationshipType === "trainer",
  );
  return (
    members.find((r) => r.athleteId === activeAthleteId) ?? members[0] ?? null
  );
}

/**
 * Invited coaches and trainers accept notices for themselves only. They never
 * own the athlete, so the athlete record and profile are left untouched.
 */
async function acknowledgeSupportMemberNotices(
  tx: OwnershipStore,
  input: {
    userId: string;
    athleteId: string;
    relationshipId: string;
    privacyVersion: string;
    termsVersion: string;
  },
): Promise<CreateOwnedAthleteProfileResult> {
  const privacyVersion = input.privacyVersion.trim();
  const termsVersion = input.termsVersion.trim();
  if (!privacyVersion || !termsVersion) {
    throw new OwnershipAuthorizationError(
      "Privacy and Terms versions are required.",
    );
  }
  if (
    isPlaceholderPolicyVersion(privacyVersion) ||
    isPlaceholderPolicyVersion(termsVersion)
  ) {
    throw new OwnershipAuthorizationError(
      "Placeholder Privacy or Terms versions cannot be recorded as approved.",
    );
  }
  await tx.setActiveAthleteId(input.userId, input.athleteId);
  const acknowledgements = await tx.insertPolicyAcknowledgements({
    userId: input.userId,
    athleteId: input.athleteId,
    source: "participant_setup",
    privacyVersion,
    termsVersion,
    acceptedAt: new Date(),
  });
  return {
    athleteId: input.athleteId,
    relationshipId: input.relationshipId,
    userId: input.userId,
    alreadyOwned: false,
    activeAthleteId: input.athleteId,
    acceptedPolicies: toAcceptedPolicies(acknowledgements),
  };
}

/**
 * Idempotent canonical Setup persistence.
 * Never creates guardian as athlete_self. Never uses DEMO_ATHLETE_ID.
 * Consent-only updates do not rewrite intake fields.
 */
export async function persistCanonicalAthleteSetup(
  store: OwnershipStore,
  input: CreateOwnedAthleteProfileInput,
): Promise<CreateOwnedAthleteProfileResult> {
  const legalAcknowledged = Boolean(input.legalAcknowledged);

  if (input.consentUpdateOnly && !legalAcknowledged) {
    throw new OwnershipAuthorizationError(
      "Privacy and Terms acknowledgement is required.",
    );
  }

  if (!input.consentUpdateOnly) {
    if (!input.relationshipIntent || !input.classification) {
      throw new OwnershipAuthorizationError(
        "Check your profile details and try again.",
      );
    }
    const safeguards = evaluateCanonicalSetupSafeguards({
      relationshipIntent: input.relationshipIntent,
      classification: input.classification,
      guardianAcknowledged: input.guardianAcknowledged,
    });
    if (!safeguards.ok) {
      throw new OwnershipAuthorizationError(safeguards.reason);
    }
  }

  const relationshipType =
    input.relationshipIntent === "parent_or_guardian"
      ? "guardian"
      : "athlete_self";
  const permissionScope = defaultScopeForRelationship(relationshipType);

  const run = store.runInTransaction
    ? store.runInTransaction.bind(store)
    : async <T>(fn: (tx: OwnershipStore) => Promise<T>) => fn(store);

  return run(async (tx) => {
    const user = await requireCurrentInternalUser(tx);
    const existing = await tx.listActiveRelationshipsForUser(user.id);
    const addingAthlete = Boolean(input.addAnotherAthlete) && !input.consentUpdateOnly;
    if (addingAthlete) {
      if (relationshipType !== "guardian") {
        throw new OwnershipAuthorizationError(
          "Only a parent or guardian can add another athlete.",
        );
      }
      const guardianLinks = existing.filter((r) => r.relationshipType === "guardian");
      if (guardianLinks.length === 0) {
        throw new OwnershipAuthorizationError(
          "Create your first athlete profile before adding another athlete.",
        );
      }
      if (guardianLinks.length >= MAX_GUARDIAN_ATHLETES) {
        throw new OwnershipAuthorizationError(
          `A family account can manage up to ${MAX_GUARDIAN_ATHLETES} athletes.`,
        );
      }
      if (!normalizeDisplayName(input.displayName ?? "")) {
        throw new OwnershipAuthorizationError("Enter the athlete's name.");
      }
    }
    const linked = addingAthlete
      ? null
      : findLinkedRelationship(existing, user.activeAthleteId);

    if (linked) {
      assertNotDemoAthleteOwnership(linked.athleteId);
      if (linked.athleteId === DEMO_ATHLETE_ID) {
        throw new OwnershipAuthorizationError();
      }
      if (input.consentUpdateOnly) {
        return bindOwnedAthleteContext(tx, {
          userId: user.id,
          athleteId: linked.athleteId,
          relationshipId: linked.id,
          alreadyOwned: true,
          consentUpdateOnly: true,
          recordAcknowledgements: true,
          privacyVersion: input.privacyVersion,
          termsVersion: input.termsVersion,
        });
      }
      const athlete = await tx.findAthleteById(linked.athleteId);
      const displayName =
        normalizeDisplayName(input.displayName ?? "") ||
        athlete?.displayName ||
        user.fullName?.trim() ||
        "Athlete";
      const patch = profilePatchFromInput(input, displayName, athlete?.primarySport);
      return bindOwnedAthleteContext(tx, {
        userId: user.id,
        athleteId: linked.athleteId,
        relationshipId: linked.id,
        alreadyOwned: true,
        recordAcknowledgements: legalAcknowledged,
        privacyVersion: input.privacyVersion,
        termsVersion: input.termsVersion,
        ...patch,
      });
    }

    if (input.consentUpdateOnly) {
      const member = findSupportMemberRelationship(existing, user.activeAthleteId);
      if (!member) {
        throw new OwnershipAuthorizationError(
          "Accept updated Privacy and Terms after your athlete profile exists.",
        );
      }
      assertNotDemoAthleteOwnership(member.athleteId);
      return acknowledgeSupportMemberNotices(tx, {
        userId: user.id,
        athleteId: member.athleteId,
        relationshipId: member.id,
        privacyVersion: input.privacyVersion,
        termsVersion: input.termsVersion,
      });
    }

    if (!legalAcknowledged) {
      throw new OwnershipAuthorizationError(
        "Privacy and Terms acknowledgement is required.",
      );
    }

    const displayName =
      normalizeDisplayName(input.displayName ?? "") ||
      user.fullName?.trim() ||
      "Athlete";
    const patch = profilePatchFromInput(input, displayName);

    const athlete = await tx.insertAthlete({
      userId: user.id,
      ...patch,
    });
    assertNotDemoAthleteOwnership(athlete.id);
    if (athlete.id === DEMO_ATHLETE_ID) {
      throw new OwnershipAuthorizationError();
    }

    let relationship;
    try {
      relationship = await tx.insertRelationship({
        athleteId: athlete.id,
        userId: user.id,
        relationshipType,
        permissionScope,
        status: "active",
        createdByUserId: user.id,
        acceptedAt: new Date(),
      });
    } catch (err) {
      if (addingAthlete) throw err;
      const raced = findLinkedRelationship(
        await tx.listActiveRelationshipsForUser(user.id),
        user.activeAthleteId,
      );
      if (raced) {
        assertNotDemoAthleteOwnership(raced.athleteId);
        return bindOwnedAthleteContext(tx, {
          userId: user.id,
          athleteId: raced.athleteId,
          relationshipId: raced.id,
          alreadyOwned: true,
          recordAcknowledgements: legalAcknowledged,
          privacyVersion: input.privacyVersion,
          termsVersion: input.termsVersion,
          ...patch,
        });
      }
      throw err;
    }

    await tx.insertAudit({
      action: "athlete_ownership_created",
      actorUserId: user.id,
      athleteId: athlete.id,
      entityType: "athlete_user_relationship",
      entityId: relationship.id,
      summary: `${relationshipType} ownership created via setup`,
      metadata: redactOwnershipAuditMetadata({
        relationshipType,
        source: "participant_setup",
      }),
    });
    await tx.insertAudit({
      action: "relationship_granted",
      actorUserId: user.id,
      athleteId: athlete.id,
      entityType: "athlete_user_relationship",
      entityId: relationship.id,
      summary: `${relationshipType} granted via setup`,
      metadata: redactOwnershipAuditMetadata({
        relationshipType,
        source: "participant_setup",
      }),
    });

    return bindOwnedAthleteContext(tx, {
      userId: user.id,
      athleteId: athlete.id,
      relationshipId: relationship.id,
      alreadyOwned: false,
      recordAcknowledgements: true,
      privacyVersion: input.privacyVersion,
      termsVersion: input.termsVersion,
      ...patch,
    });
  });
}

/** @deprecated Use persistCanonicalAthleteSetup — same persistence endpoint. */
export async function createOwnedAthleteProfile(
  store: OwnershipStore,
  input: CreateOwnedAthleteProfileInput,
): Promise<CreateOwnedAthleteProfileResult> {
  return persistCanonicalAthleteSetup(store, input);
}

export function isSetupAuthError(err: unknown): boolean {
  return (
    err instanceof AuthenticationRequiredError ||
    err instanceof AccountDisabledError
  );
}
