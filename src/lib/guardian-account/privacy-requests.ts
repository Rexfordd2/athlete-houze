/**
 * Revocation, deletion, correction, and export request lifecycle.
 *
 * Preview states only — production persistence is disabled. Export remains
 * unavailable until secure identity / re-authentication requirements exist.
 */

import { randomUUID } from "node:crypto";
import { PRIVACY_REQUEST_STATUSES } from "./privacy-request-statuses";
import type {
  OpaqueId,
  PrivacyRequest,
  PrivacyRequestStatus,
  PrivacyRequestType,
} from "./types";

export { PRIVACY_REQUEST_STATUSES };

export type CreatePrivacyRequestInput = {
  familyAccountId: OpaqueId | null;
  requesterPartyId: OpaqueId;
  subjectMembershipId: OpaqueId;
  requestType: PrivacyRequestType;
  reasonCode?: string | null;
  now?: Date;
};

export function createPrivacyRequest(
  input: CreatePrivacyRequestInput,
): PrivacyRequest {
  const now = (input.now ?? new Date()).toISOString();
  const initialStatus: PrivacyRequestStatus =
    input.requestType === "export"
      ? "identity_check_required"
      : "requested";

  return {
    id: randomUUID(),
    familyAccountId: input.familyAccountId,
    requesterPartyId: input.requesterPartyId,
    subjectMembershipId: input.subjectMembershipId,
    requestType: input.requestType,
    status: initialStatus,
    reasonCode:
      input.requestType === "export"
        ? "export_requires_reauthentication_policy"
        : (input.reasonCode ?? null),
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    previewOnly: true,
  };
}

const ALLOWED_TRANSITIONS: Record<
  PrivacyRequestStatus,
  readonly PrivacyRequestStatus[]
> = {
  requested: ["identity_check_required", "approved", "cancelled"],
  identity_check_required: ["approved", "cancelled", "partially_denied_with_reason"],
  approved: ["processing", "cancelled"],
  processing: ["completed", "partially_denied_with_reason"],
  completed: [],
  partially_denied_with_reason: [],
  cancelled: [],
};

export function transitionPrivacyRequest(
  request: PrivacyRequest,
  next: PrivacyRequestStatus,
  reasonCode?: string | null,
  now?: Date,
):
  | { ok: true; request: PrivacyRequest }
  | { ok: false; reason: string } {
  const allowed = ALLOWED_TRANSITIONS[request.status];
  if (!allowed.includes(next)) {
    return {
      ok: false,
      reason: `Cannot transition privacy request from ${request.status} to ${next}.`,
    };
  }

  if (request.requestType === "export" && next === "completed") {
    return {
      ok: false,
      reason:
        "Export is unavailable until secure identity and re-authentication requirements are defined.",
    };
  }

  const stamp = (now ?? new Date()).toISOString();
  return {
    ok: true,
    request: {
      ...request,
      status: next,
      reasonCode: reasonCode ?? request.reasonCode,
      updatedAt: stamp,
      completedAt:
        next === "completed" || next === "partially_denied_with_reason"
          ? stamp
          : request.completedAt,
      previewOnly: true,
    },
  };
}

export function cancelPrivacyRequest(
  request: PrivacyRequest,
  now?: Date,
): ReturnType<typeof transitionPrivacyRequest> {
  return transitionPrivacyRequest(request, "cancelled", "cancelled_by_requester", now);
}

/** Revocation immediately removes private-profile eligibility. */
export function revocationCreatesEligibilityHold(
  requestType: PrivacyRequestType,
  status: PrivacyRequestStatus,
): boolean {
  if (requestType !== "revoke_approval") return false;
  return status === "requested" || status === "approved" || status === "processing" || status === "completed";
}

export function deletionCreatesEligibilityHold(
  requestType: PrivacyRequestType,
  status: PrivacyRequestStatus,
): boolean {
  if (requestType !== "deletion") return false;
  return (
    status === "requested" ||
    status === "approved" ||
    status === "processing" ||
    status === "completed"
  );
}

export {
  DELETION_RETENTION_NOTICE,
  EXPORT_UNAVAILABLE_NOTICE,
} from "./notices";
