/**
 * Public beta conversion.
 *
 * Public pages route visitors into the account flow instead of embedding an
 * operator inbox address or collecting personal details in page HTML. The
 * authenticated beta workspace owns the next step after sign-up.
 */

import { buildAuthEntryHref } from "@/lib/auth/safe-redirect";

/** Legacy monitored inbox used only by the separate Founding Athlete pilot. */
export const MANUAL_BETA_CONTACT_EMAIL = "monstermasteryfb@gmail.com";

export const MANUAL_BETA_CTA_LABEL = "Create Beta Account";

export const MANUAL_BETA_HEADLINE = "Join the Athlete Houze Private Beta";

export const MANUAL_BETA_EXPLAINER =
  "Create an account to enter the private beta workspace. Durable athlete saving and sharing remain gated until the required acknowledgements are available.";

export const MANUAL_BETA_MINOR_NOTICE =
  "You must be 13 or older. Athletes ages 13–17 need a parent or legal guardian.";

export const MANUAL_BETA_PRIVACY_NOTICE =
  "No intake answers are attached to this link. Review the Privacy notice and Terms before creating an account.";

/**
 * Kept under the legacy export name so existing callers remain stable. The
 * returned destination is same-origin and contains no email address or intake data.
 */
export function buildManualBetaMailtoHref(): string {
  return buildAuthEntryHref("sign-up", "/football");
}
