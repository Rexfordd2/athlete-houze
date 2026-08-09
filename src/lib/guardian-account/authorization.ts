/**
 * Server-side guardian-account authorization service.
 *
 * Deny by default. Feature flags, legal gates, and eligibility must all pass
 * before any private write. Client-supplied IDs are never authorization proof.
 */

import { deriveConsentGrantFromLedger } from "./consent-ledger";
import { evaluatePrivateProfileEligibility } from "./eligibility";
import {
  isCoachSharingEnabled,
  isGuardianAccountsEnabled,
  isGuardianInvitesEnabled,
  isNilDealExecutionEnabled,
  isPrivateProfileSavingEnabled,
  isPublicAthleteProfilesEnabled,
  isRecruiterSharingEnabled,
  isSponsorDiscoveryEnabled,
  isAutomatedOutreachEnabled,
  type GuardianAccountFlagEnv,
} from "./feature-flags";
import {
  minorMayPublishOrShare,
  partyMayEventually,
  isDisclosureScopeDisabled,
} from "./permissions";
import type { GuardianAccountRepository } from "./repository";
import type {
  AccountAgeBand,
  ConsentScope,
  OpaqueId,
  PrivateProfileEligibilityResult,
} from "./types";

export type AuthorizationDecision =
  | { allowed: true }
  | { allowed: false; reason: string; recovery: string };

export type ResolveEligibilityInput = {
  repo: GuardianAccountRepository;
  ageBand: AccountAgeBand | null;
  activeController: "guardian" | "adult_athlete" | "none";
  membershipId: OpaqueId | null;
  clientSuppliedAuthorizationIds?: {
    guardianId?: OpaqueId;
    athleteId?: OpaqueId;
    familyId?: OpaqueId;
    role?: string;
    consentStatus?: string;
    ownershipStatus?: string;
  };
  env?: GuardianAccountFlagEnv;
};

export async function resolvePrivateProfileEligibility(
  input: ResolveEligibilityInput,
): Promise<PrivateProfileEligibilityResult> {
  const membershipId = input.membershipId;
  let guardianRelationship = null;
  let privateStorageConsent = null;
  let deletionHold = false;
  let revocationHold = false;
  let accessPaused = false;
  let assuranceStatus = undefined as
    | import("./types").AssuranceStatus[]
    | undefined;

  if (membershipId && input.repo.kind === "memory") {
    const relationships =
      await input.repo.listActiveGuardianRelationshipsForMembership(membershipId);
    guardianRelationship = relationships[0] ?? null;
    assuranceStatus = guardianRelationship?.assuranceStatuses;

    const events = await input.repo.listConsentEventsForMembership(membershipId);
    privateStorageConsent = deriveConsentGrantFromLedger({
      events,
      familyAccountId: guardianRelationship?.familyAccountId ?? null,
      subjectMembershipId: membershipId,
      scope: "private_profile_storage",
    });

    const requests = await input.repo.listPrivacyRequestsForMembership(membershipId);
    deletionHold = requests.some(
      (r) =>
        r.requestType === "deletion" &&
        ["requested", "approved", "processing", "completed"].includes(r.status),
    );
    revocationHold =
      privateStorageConsent.status === "revoked" ||
      requests.some(
        (r) =>
          r.requestType === "revoke_approval" &&
          ["requested", "approved", "processing", "completed"].includes(r.status),
      );

    const membership = await input.repo.findAthleteMembership(membershipId);
    accessPaused = membership?.accessStatus === "paused";
  }

  return evaluatePrivateProfileEligibility({
    ageBand: input.ageBand,
    activeController: input.activeController,
    guardianRelationship,
    privateStorageConsent,
    deletionHold,
    revocationHold,
    accessPaused,
    clientSuppliedAuthorizationIds: input.clientSuppliedAuthorizationIds,
    assuranceStatus,
    env: input.env,
  });
}

export function authorizeGuardianAccountsFeature(
  env: GuardianAccountFlagEnv = process.env,
): AuthorizationDecision {
  if (!isGuardianAccountsEnabled(env)) {
    return {
      allowed: false,
      reason: "Guardian accounts are disabled.",
      recovery:
        "Session-only Command Center and Recruiting Board remain available without a saved account.",
    };
  }
  return { allowed: true };
}

export function authorizePrivateProfileWrite(input: {
  eligibility: PrivateProfileEligibilityResult;
  env?: GuardianAccountFlagEnv;
}): AuthorizationDecision {
  if (!isPrivateProfileSavingEnabled(input.env)) {
    return {
      allowed: false,
      reason: "Private profile saving is disabled.",
      recovery:
        "Continue with session-only tools. Private saving activates only after legal approval, migrations, and explicit feature flags.",
    };
  }
  if (!input.eligibility.eligible) {
    return {
      allowed: false,
      reason: `Private profile write blocked (${input.eligibility.reasonCodes.join(", ")}).`,
      recovery:
        input.eligibility.missingRequirements[0] ??
        "Review account readiness for remaining requirements.",
    };
  }
  return { allowed: true };
}

export function authorizeSharing(input: {
  scope: ConsentScope;
  ageBand: AccountAgeBand | null;
  env?: GuardianAccountFlagEnv;
}): AuthorizationDecision {
  if (input.ageBand === "ages_13_17" || input.ageBand === "under_13") {
    if (!minorMayPublishOrShare()) {
      return {
        allowed: false,
        reason: "Minors cannot publish or share profiles.",
        recovery: "Sharing stays disabled for minor athletes in this phase.",
      };
    }
  }

  if (isDisclosureScopeDisabled(input.scope) || input.scope !== "private_profile_storage") {
    const env = input.env ?? process.env;
    if (input.scope === "coach_disclosure" && !isCoachSharingEnabled(env)) {
      return {
        allowed: false,
        reason: "Coach sharing is disabled.",
        recovery: "Coach disclosure remains off until separately approved.",
      };
    }
    if (input.scope === "recruiter_disclosure" && !isRecruiterSharingEnabled(env)) {
      return {
        allowed: false,
        reason: "Recruiter sharing is disabled.",
        recovery: "Recruiter disclosure remains off until separately approved.",
      };
    }
    if (input.scope === "public_profile" && !isPublicAthleteProfilesEnabled(env)) {
      return {
        allowed: false,
        reason: "Public athlete profiles are disabled.",
        recovery: "Public profiles remain off by default.",
      };
    }
    if (input.scope === "sponsor_discovery" && !isSponsorDiscoveryEnabled(env)) {
      return {
        allowed: false,
        reason: "Sponsor discovery is disabled.",
        recovery: "Sponsor discovery remains off by default.",
      };
    }
    return {
      allowed: false,
      reason: "Requested sharing scope is disabled in this phase.",
      recovery: "Only private storage may be considered later; sharing stays off.",
    };
  }

  return { allowed: false, reason: "Sharing is disabled.", recovery: "Sharing stays off." };
}

export function authorizeInvitationIssue(
  env: GuardianAccountFlagEnv = process.env,
): AuthorizationDecision {
  if (!isGuardianInvitesEnabled(env)) {
    return {
      allowed: false,
      reason: "Guardian invitations are disabled.",
      recovery:
        "Invitation delivery stays off until GUARDIAN_INVITES_ENABLED is explicitly enabled after counsel review.",
    };
  }
  return { allowed: true };
}

export function authorizeAutomatedOutreach(
  env: GuardianAccountFlagEnv = process.env,
): AuthorizationDecision {
  if (!isAutomatedOutreachEnabled(env)) {
    return {
      allowed: false,
      reason: "Automated outreach is disabled.",
      recovery: "Draft-only outreach remains the product boundary.",
    };
  }
  return {
    allowed: false,
    reason: "Automated outreach remains disabled by product policy.",
    recovery: "No automated email or SMS outreach is available.",
  };
}

export function authorizeNilExecution(
  env: GuardianAccountFlagEnv = process.env,
): AuthorizationDecision {
  if (!isNilDealExecutionEnabled(env)) {
    return {
      allowed: false,
      reason: "NIL deal execution is disabled.",
      recovery: "Enterprise NIL execution is not activated.",
    };
  }
  return {
    allowed: false,
    reason: "NIL deal execution remains disabled by product policy.",
    recovery: "NIL execution is not available.",
  };
}

export function authorizePartyCapability(input: {
  kind: import("./types").AccountPartyKind;
  capability: string;
}): AuthorizationDecision {
  if (!partyMayEventually(input.kind, input.capability)) {
    return {
      allowed: false,
      reason: `Capability "${input.capability}" is not permitted for ${input.kind}.`,
      recovery: "Use an allowed privacy or guardian control instead.",
    };
  }
  return {
    allowed: false,
    reason: "Capability is recognized but runtime activation remains gated.",
    recovery:
      "Feature flags, legal documents, and production persistence must be approved before this capability can run.",
  };
}
