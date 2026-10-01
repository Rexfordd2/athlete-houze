/**
 * Account readiness projection for /account/readiness.
 *
 * Every status must be honest. Never display "verified guardian" when only
 * email control and relationship attestation exist.
 */

import { resolveAgeBandEntry } from "./age-band-entry";
import { evaluatePrivateProfileEligibility } from "./eligibility";
import { readGuardianAccountFlags } from "./feature-flags";
import { ASSURANCE_LABELS } from "./notices";
import { readGuardianLegalDocumentGate } from "./legal-document-gate";
import { evaluateProductionPersistenceGate } from "./persistence-gate";
import { DISABLED_DISCLOSURE_SCOPES } from "./permissions";
import type {
  AccountAgeBand,
  AssuranceStatus,
  ConsentGrant,
  GuardianRelationship,
  PrivateProfileEligibilityResult,
  ReadinessLabel,
} from "./types";

export type AccountReadinessView = {
  ageBandStatus: {
    label: ReadinessLabel;
    ageBand: AccountAgeBand | null;
    detail: string;
  };
  accountController: {
    label: ReadinessLabel;
    controller: "guardian" | "adult_athlete" | "none";
    detail: string;
  };
  guardianRelationship: {
    label: ReadinessLabel;
    detail: string;
    assuranceLabels: string[];
  };
  approvalStatus: {
    label: ReadinessLabel;
    detail: string;
  };
  legalDocumentReadiness: {
    label: ReadinessLabel;
    detail: string;
  };
  privateSavingEligibility: {
    label: ReadinessLabel;
    eligible: boolean;
    detail: string;
    reasonCodes: string[];
  };
  sharingStatus: {
    label: ReadinessLabel;
    detail: string;
    disabledScopes: string[];
  };
  privacyControls: {
    label: ReadinessLabel;
    detail: string;
    previewOnly: true;
  };
  remainingRequirements: string[];
  featureFlags: Record<string, boolean>;
  eligibility: PrivateProfileEligibilityResult;
};

export type BuildReadinessInput = {
  ageBand: AccountAgeBand | null;
  activeController: "guardian" | "adult_athlete" | "none";
  guardianRelationship?: GuardianRelationship | null;
  privateStorageConsent?: ConsentGrant | null;
  deletionHold?: boolean;
  revocationHold?: boolean;
  accessPaused?: boolean;
  assuranceStatus?: AssuranceStatus[];
  env?: Record<string, string | undefined>;
};

function legalLabel(
  ready: boolean,
  unapproved: boolean,
): ReadinessLabel {
  if (ready) return "Ready";
  if (unapproved) return "Pending approved policy documents";
  return "Pending approved policy documents";
}

export function buildAccountReadinessView(
  input: BuildReadinessInput,
): AccountReadinessView {
  const env = input.env ?? process.env;
  const flags = readGuardianAccountFlags(env);
  const legal = readGuardianLegalDocumentGate(env);
  const persistence = evaluateProductionPersistenceGate(env);

  const eligibility = evaluatePrivateProfileEligibility({
    ageBand: input.ageBand,
    activeController: input.activeController,
    guardianRelationship: input.guardianRelationship ?? null,
    privateStorageConsent: input.privateStorageConsent ?? null,
    deletionHold: input.deletionHold ?? false,
    revocationHold: input.revocationHold ?? false,
    accessPaused: input.accessPaused ?? false,
    assuranceStatus: input.assuranceStatus,
    env,
  });

  const ageDecision = input.ageBand
    ? resolveAgeBandEntry(input.ageBand)
    : null;

  const remaining = [...eligibility.missingRequirements];
  if (!flags.PRIVATE_PROFILE_SAVING_ENABLED) {
    remaining.push("PRIVATE_PROFILE_SAVING_ENABLED must remain false until activation review");
  }
  if (!persistence.available) {
    remaining.push("Production migrations not authorized");
  }

  const assurance = eligibility.assuranceStatus.map((s) => ASSURANCE_LABELS[s]);
  const consent = input.privateStorageConsent?.status ?? "none";

  return {
    ageBandStatus: {
      label: input.ageBand
        ? input.ageBand === "under_13"
          ? "Disabled"
          : "Ready"
        : "Information needed",
      ageBand: input.ageBand,
      detail: ageDecision?.explanation ?? "Select an age band to continue. No date of birth is collected.",
    },
    accountController: {
      label:
        input.activeController === "none"
          ? input.ageBand === "ages_13_17"
            ? "Pending guardian action"
            : "Not connected"
          : "Ready",
      controller: input.activeController,
      detail:
        input.activeController === "guardian"
          ? "Guardian-controlled family account path selected."
          : input.activeController === "adult_athlete"
            ? "Adult self-controlled account path selected."
            : "No account controller is connected. Session-only tools remain available.",
    },
    guardianRelationship: {
      label: input.guardianRelationship?.status === "active"
        ? "Ready"
        : input.ageBand === "ages_13_17"
          ? "Pending guardian action"
          : "Not connected",
      detail:
        input.ageBand === "ages_13_17"
          ? "A guardian relationship is required. Email control is not legal-guardian verification."
          : input.ageBand === "ages_18_plus"
            ? "Adult accounts are self-controlled; guardian relationship is optional."
            : "Guardian relationship is not applicable until an eligible age band is selected.",
      assuranceLabels: assurance,
    },
    approvalStatus: {
      label:
        consent === "active"
          ? "Ready"
          : consent === "revoked"
            ? "Disabled"
            : input.ageBand === "ages_13_17"
              ? "Pending guardian action"
              : "Information needed",
      detail:
        consent === "active"
          ? "Private-storage approval is recorded in the consent ledger."
          : consent === "revoked"
            ? "Approval was revoked. Private-profile eligibility is false and sharing stays disabled."
            : "No active private-storage approval is recorded.",
    },
    legalDocumentReadiness: {
      label: legalLabel(
        legal.ready,
        !legal.ready &&
          ("reasonCodes" in legal
            ? legal.reasonCodes.includes("legal_documents_unapproved")
            : false),
      ),
      detail: legal.ready
        ? "Counsel-approved legal document configuration is present."
        : legal.explanation,
    },
    privateSavingEligibility: {
      label: eligibility.eligible ? "Ready" : "Disabled",
      eligible: eligibility.eligible,
      detail: eligibility.eligible
        ? "Private profile saving eligibility checks passed."
        : "Private athlete saving is blocked. This foundation is dormant behind fail-closed flags.",
      reasonCodes: eligibility.reasonCodes,
    },
    sharingStatus: {
      label: "Disabled",
      detail:
        "Public, recruiter, coach, and sponsor sharing remain disabled. Automated outreach and NIL execution stay off.",
      disabledScopes: [...DISABLED_DISCLOSURE_SCOPES],
    },
    privacyControls: {
      label: "Disabled",
      detail:
        "Revocation, deletion, correction, and export controls are preview states only. Production persistence is not connected.",
      previewOnly: true,
    },
    remainingRequirements: Array.from(new Set(remaining)),
    featureFlags: flags,
    eligibility,
  };
}
