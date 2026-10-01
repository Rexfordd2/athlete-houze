import type { PrivacyRequestStatus } from "./types";

export const PRIVACY_REQUEST_STATUSES: readonly PrivacyRequestStatus[] = [
  "requested",
  "identity_check_required",
  "approved",
  "processing",
  "completed",
  "partially_denied_with_reason",
  "cancelled",
] as const;
