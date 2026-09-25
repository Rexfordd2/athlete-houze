/**
 * Founding Athlete Pilot conversion destination.
 *
 * This human-guided pilot keeps the existing monitored inbox. Public beta
 * conversion remains the separate same-origin account flow.
 */

import { MANUAL_BETA_CONTACT_EMAIL } from "@/lib/recruiting-board/manual-beta-onboarding";

export const FOUNDING_PILOT_CONTACT_EMAIL = MANUAL_BETA_CONTACT_EMAIL;

export const FOUNDING_PILOT_SUBJECT = "Founding Athlete Pilot Conversation";

export const FOUNDING_PILOT_CTA_LABEL = "Discuss the Founding Athlete Pilot";

export const FOUNDING_PILOT_SECONDARY_CTA_LABEL = "Try the Free Opportunity Scan First";

export const FOUNDING_PILOT_SECONDARY_CTA_HREF = "/opportunity-scan";

export const FOUNDING_PILOT_EXTERNAL_NOTICE =
  "Selecting this action opens your email app to contact Athlete Houze. You leave the Athlete Houze page for that external mail destination.";

export const FOUNDING_PILOT_BODY_TEMPLATE = [
  "Hello Athlete Houze team,",
  "",
  "I would like to discuss the Founding Athlete Pilot.",
  "",
  "Who is sending this (parent/guardian or adult athlete 18+):",
  "Best way to reach me:",
  "What I am hoping to clarify on a fit call:",
  "",
  "I understand this is a human-guided pilot conversation, that Athlete Houze does not collect athlete information through this website, and that Athlete Houze does not contact coaches on my behalf.",
].join("\n");

/** Field names and patterns that must never appear in the mailto link. */
export const FOUNDING_PILOT_FORBIDDEN_KEYS = [
  "athleteName",
  "athleteNameOptional",
  "dateOfBirth",
  "school",
  "position",
  "graduationYear",
  "address",
  "phone",
  "medical",
  "academicGpaOptional",
  "filmLinkOptional",
  "profileLinkOptional",
  "socialHandle",
  "notes",
] as const;

export function resolveFoundingPilotContactEmail(
  email: string | null | undefined = FOUNDING_PILOT_CONTACT_EMAIL,
): string | null {
  const trimmed = email?.trim() ?? "";
  if (!trimmed || !trimmed.includes("@") || trimmed.includes(" ")) {
    return null;
  }
  return trimmed;
}

/**
 * Build the founding-pilot mailto href.
 * Throws when the approved contact destination is missing or malformed so the
 * UI can fail honestly instead of inventing a scheduling URL.
 */
export function buildFoundingPilotMailtoHref(
  email: string | null | undefined = FOUNDING_PILOT_CONTACT_EMAIL,
): string {
  const resolved = resolveFoundingPilotContactEmail(email);
  if (!resolved) {
    throw new Error(
      "Founding Athlete Pilot contact destination is not configured. Set the approved operator inbox before enabling this CTA.",
    );
  }
  const subject = encodeURIComponent(FOUNDING_PILOT_SUBJECT);
  const body = encodeURIComponent(FOUNDING_PILOT_BODY_TEMPLATE);
  return `mailto:${resolved}?subject=${subject}&body=${body}`;
}

export function tryBuildFoundingPilotMailtoHref(
  email: string | null | undefined = FOUNDING_PILOT_CONTACT_EMAIL,
): { href: string } | { error: string } {
  try {
    return { href: buildFoundingPilotMailtoHref(email) };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "Founding Athlete Pilot contact destination is unavailable.",
    };
  }
}
