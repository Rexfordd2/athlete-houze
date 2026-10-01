/**
 * Saved-profile eligibility engine.
 *
 * Fail closed. Never accept guardianId, athleteId, familyId, role, consent
 * status, or ownership status from an untrusted client as authorization proof.
 */

import {
  isGuardianAccountsEnabled,
  isPrivateProfileSavingEnabled,
  readGuardianAccountFlags,
  type GuardianAccountFlagEnv,
  type GuardianAccountFlagKey,
} from "./feature-flags";
import {
  readGuardianLegalDocumentGate,
  type GuardianLegalDocumentsEnv,
} from "./legal-document-gate";
import {
  evaluateProductionPersistenceGate,
  type PersistenceGateEnv,
} from "./persistence-gate";
import type {
  AccountAgeBand,
  AssuranceStatus,
  ConsentGrant,
  EligibilityReasonCode,
  GuardianRelationship,
  OpaqueId,
  PrivateProfileEligibilityResult,
} from "./types";

export type EligibilityEvaluationContext = {
  ageBand: AccountAgeBand | null;
  /**
   * Server-resolved controller after ownership lookup. Never trust a raw
   * client-provided role string.
   */
  activeController: "guardian" | "adult_athlete" | "none";
  guardianRelationship: GuardianRelationship | null;
  privateStorageConsent: ConsentGrant | null;
  deletionHold: boolean;
  revocationHold: boolean;
  accessPaused: boolean;
  /**
   * Any IDs claimed by the client. Presence alone is a rejection signal when
   * they are offered as authorization proof.
   */
  clientSuppliedAuthorizationIds?: {
    guardianId?: OpaqueId;
    athleteId?: OpaqueId;
    familyId?: OpaqueId;
    role?: string;
    consentStatus?: string;
    ownershipStatus?: string;
  };
  assuranceStatus?: AssuranceStatus[];
  env?: GuardianAccountFlagEnv & GuardianLegalDocumentsEnv & PersistenceGateEnv;
};

function pushUnique(list: EligibilityReasonCode[], code: EligibilityReasonCode) {
  if (!list.includes(code)) list.push(code);
}

/**
 * Deterministic private-profile eligibility evaluation.
 */
export function evaluatePrivateProfileEligibility(
  context: EligibilityEvaluationContext,
): PrivateProfileEligibilityResult {
  const env = context.env ?? process.env;
  const flags = readGuardianAccountFlags(env);
  const legal = readGuardianLegalDocumentGate(env);
  const persistence = evaluateProductionPersistenceGate(env);

  const reasonCodes: EligibilityReasonCode[] = [];
  const missingRequirements: string[] = [];
  const blockingFeatureFlags: GuardianAccountFlagKey[] = [];

  if (context.clientSuppliedAuthorizationIds) {
    const claimed = context.clientSuppliedAuthorizationIds;
    if (
      claimed.guardianId ||
      claimed.athleteId ||
      claimed.familyId ||
      claimed.role ||
      claimed.consentStatus ||
      claimed.ownershipStatus
    ) {
      pushUnique(reasonCodes, "client_supplied_ids_rejected");
      missingRequirements.push(
        "Server-resolved authorization is required; client-supplied ownership IDs are ignored",
      );
    }
  }

  if (!context.ageBand) {
    pushUnique(reasonCodes, "age_band_missing");
    missingRequirements.push("Age band selection");
  } else if (context.ageBand === "under_13") {
    pushUnique(reasonCodes, "under_13_blocked");
    missingRequirements.push("Age 13 or older");
  }

  if (!flags.GUARDIAN_ACCOUNTS_ENABLED) {
    blockingFeatureFlags.push("GUARDIAN_ACCOUNTS_ENABLED");
    pushUnique(reasonCodes, "feature_flag_disabled");
  }
  if (!flags.PRIVATE_PROFILE_SAVING_ENABLED) {
    blockingFeatureFlags.push("PRIVATE_PROFILE_SAVING_ENABLED");
    pushUnique(reasonCodes, "feature_flag_disabled");
  }

  if (!legal.ready) {
    if (legal.reasonCodes.includes("legal_placeholder_rejected")) {
      pushUnique(reasonCodes, "legal_placeholder_rejected");
    } else if (legal.reasonCodes.includes("legal_documents_unapproved")) {
      pushUnique(reasonCodes, "legal_documents_unapproved");
    } else if (legal.reasonCodes.includes("legal_hash_mismatch")) {
      pushUnique(reasonCodes, "legal_hash_mismatch");
    } else {
      pushUnique(reasonCodes, "legal_documents_not_configured");
    }
    missingRequirements.push(...legal.missing);
  }

  if (!persistence.available) {
    for (const code of persistence.reasonCodes) {
      pushUnique(reasonCodes, code as EligibilityReasonCode);
    }
    missingRequirements.push(persistence.explanation);
  }

  if (context.deletionHold) {
    pushUnique(reasonCodes, "deletion_hold");
    missingRequirements.push("No active deletion hold");
  }
  if (context.revocationHold) {
    pushUnique(reasonCodes, "revocation_hold");
    missingRequirements.push("No active revocation hold");
  }
  if (context.accessPaused) {
    pushUnique(reasonCodes, "access_paused");
    missingRequirements.push("Athlete access is not paused");
  }

  const consentStatus = context.privateStorageConsent?.status ?? "none";

  if (context.ageBand === "ages_13_17") {
    if (context.activeController !== "guardian") {
      pushUnique(reasonCodes, "guardian_required");
      missingRequirements.push("Authenticated guardian controller");
    }
    const rel = context.guardianRelationship;
    if (!rel || rel.status !== "active") {
      pushUnique(reasonCodes, "guardian_relationship_inactive");
      missingRequirements.push("Active guardian relationship");
    }
    if (consentStatus === "revoked") {
      pushUnique(reasonCodes, "guardian_approval_revoked");
      missingRequirements.push("Active guardian storage approval");
    } else if (consentStatus !== "active") {
      pushUnique(reasonCodes, "guardian_approval_missing");
      missingRequirements.push("Guardian private-storage approval");
    }
  }

  if (context.ageBand === "ages_18_plus") {
    if (context.activeController !== "adult_athlete") {
      pushUnique(reasonCodes, "adult_control_required");
      missingRequirements.push("Adult self-controlled account");
    }
    if (consentStatus === "revoked") {
      pushUnique(reasonCodes, "revocation_hold");
    } else if (consentStatus !== "active") {
      pushUnique(reasonCodes, "guardian_approval_missing");
      missingRequirements.push("Adult private-storage acceptance");
    }
  }

  const assuranceStatus: AssuranceStatus[] = context.assuranceStatus?.length
    ? [...context.assuranceStatus]
    : ["identity_assurance_not_configured"];

  if (
    context.ageBand === "ages_13_17" &&
    !assuranceStatus.includes("guardian_approval_recorded")
  ) {
    // Assurance limitation is informational; eligibility already fails without
    // ledger approval. Keep identity assurance honestly unconfigured.
    if (!assuranceStatus.includes("identity_assurance_not_configured")) {
      assuranceStatus.push("identity_assurance_not_configured");
    }
  }

  const eligible =
    reasonCodes.length === 0 &&
    isGuardianAccountsEnabled(env) &&
    isPrivateProfileSavingEnabled(env) &&
    legal.ready &&
    persistence.available &&
    !context.deletionHold &&
    !context.revocationHold &&
    !context.accessPaused;

  if (eligible) {
    return {
      eligible: true,
      reasonCodes: ["eligible"],
      missingRequirements: [],
      blockingFeatureFlags: [],
      activeController: context.activeController,
      consentStatus,
      legalDocumentStatus: "ready",
      migrationStatus: persistence.migrationStatus,
      assuranceStatus,
    };
  }

  return {
    eligible: false,
    reasonCodes: reasonCodes.length ? reasonCodes : ["feature_flag_disabled"],
    missingRequirements,
    blockingFeatureFlags,
    activeController: context.activeController,
    consentStatus,
    legalDocumentStatus: legal.ready
      ? "ready"
      : legal.reasonCodes.includes("legal_documents_unapproved")
        ? "pending_legal_approval"
        : "misconfigured",
    migrationStatus: persistence.migrationStatus,
    assuranceStatus,
  };
}
