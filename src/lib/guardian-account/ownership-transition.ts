/**
 * Adult ownership transition workflow (guarded / dormant).
 *
 * Never auto-transfer based on an unstored birthdate. Actual transfer stays
 * disabled until counsel defines age assurance and dispute handling.
 */

import { randomUUID } from "node:crypto";
import {
  ADULT_TRANSITION_PREVIEW_NOTICE,
  attemptAutomaticAdultTransition,
  wouldOrphanMinorProfile,
} from "./notices";
import type {
  OpaqueId,
  OwnershipTransition,
} from "./types";

export {
  ADULT_TRANSITION_PREVIEW_NOTICE,
  attemptAutomaticAdultTransition,
  wouldOrphanMinorProfile,
};

export type CreateOwnershipTransitionInput = {
  familyAccountId: OpaqueId;
  athleteMembershipId: OpaqueId;
  initiatedByPartyId: OpaqueId;
  now?: Date;
};

export function createOwnershipTransitionRequest(
  input: CreateOwnershipTransitionInput,
): OwnershipTransition {
  const now = (input.now ?? new Date()).toISOString();
  return {
    id: randomUUID(),
    familyAccountId: input.familyAccountId,
    athleteMembershipId: input.athleteMembershipId,
    initiatedByPartyId: input.initiatedByPartyId,
    status: "awaiting_counsel_configuration",
    adultAttestedAt: null,
    reauthenticatedAt: null,
    legalAcceptedAt: null,
    completedAt: null,
    reasonCode: "adult_transition_disabled_pending_counsel",
    createdAt: now,
    updatedAt: now,
  };
}

export function advanceOwnershipTransition(
  transition: OwnershipTransition,
  step:
    | "adult_attestation"
    | "reauthentication"
    | "legal_acceptance"
    | "complete_transfer",
  now?: Date,
):
  | { ok: true; transition: OwnershipTransition }
  | { ok: false; reason: string } {
  const stamp = (now ?? new Date()).toISOString();

  if (transition.status === "completed" || transition.status === "cancelled") {
    return { ok: false, reason: `Transition is already ${transition.status}.` };
  }

  // Keep transfer disabled until counsel configuration lands.
  if (
    transition.status === "awaiting_counsel_configuration" ||
    step === "complete_transfer"
  ) {
    return {
      ok: false,
      reason:
        "Ownership transfer remains disabled until counsel defines age assurance and dispute handling. Guardian control is not silently removed.",
    };
  }

  if (step === "adult_attestation") {
    return {
      ok: true,
      transition: {
        ...transition,
        status: "awaiting_reauthentication",
        adultAttestedAt: stamp,
        updatedAt: stamp,
      },
    };
  }

  if (step === "reauthentication") {
    return {
      ok: true,
      transition: {
        ...transition,
        status: "awaiting_legal_acceptance",
        reauthenticatedAt: stamp,
        updatedAt: stamp,
      },
    };
  }

  return {
    ok: true,
    transition: {
      ...transition,
      status: "awaiting_counsel_configuration",
      legalAcceptedAt: stamp,
      updatedAt: stamp,
      reasonCode: "adult_transition_disabled_pending_counsel",
    },
  };
}
