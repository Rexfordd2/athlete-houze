/**
 * Manual beta onboarding conversion.
 *
 * Private athlete saving is blocked in this beta, so the only real conversion is
 * a human-to-human request to the monitored operator inbox. The mailto body is a
 * fixed template: no intake answers, names, GPA, film links, phone numbers or
 * addresses are ever prefilled, so nothing private is transmitted automatically.
 */

export const MANUAL_BETA_CONTACT_EMAIL = "monstermasteryfb@gmail.com";

export const MANUAL_BETA_SUBJECT = "Athlete Houze Private Beta Request";

export const MANUAL_BETA_CTA_LABEL = "Request Manual Beta Onboarding";

export const MANUAL_BETA_HEADLINE = "Partner With Athlete Houze";

export const MANUAL_BETA_EXPLAINER =
  "Private beta onboarding is manual and human-reviewed. Send a short request and an operator will reply to arrange onboarding. Athlete Houze never emails or texts coaches on your behalf.";

export const MANUAL_BETA_MINOR_NOTICE =
  "Under 18? A parent or guardian should send this request, not the athlete.";

export const MANUAL_BETA_PRIVACY_NOTICE =
  "Nothing from this preview is attached. Your answers stay in this browser session and are not sent with the request.";

/**
 * Fixed body template. Intentionally contains only prompts the sender fills in
 * themselves — never values read from intake state.
 */
export const MANUAL_BETA_BODY_TEMPLATE = [
  "Hello Athlete Houze team,",
  "",
  "I would like to request manual private beta onboarding.",
  "",
  "Who is sending this (athlete, parent/guardian, coach):",
  "Best way to reach me:",
  "What I am trying to do:",
  "",
  "I understand onboarding is manual and that Athlete Houze does not contact coaches on my behalf.",
].join("\n");

/** Intake-derived field names that must never appear in the mailto link. */
export const MANUAL_BETA_FORBIDDEN_KEYS = [
  "athleteNameOptional",
  "academicGpaOptional",
  "filmLinkOptional",
  "profileLinkOptional",
  "notes",
  "phone",
  "address",
] as const;

export function buildManualBetaMailtoHref(): string {
  // Percent-encoding rather than URLSearchParams: mail clients render the `+`
  // form-encoding of spaces literally in the subject line.
  const subject = encodeURIComponent(MANUAL_BETA_SUBJECT);
  const body = encodeURIComponent(MANUAL_BETA_BODY_TEMPLATE);
  return `mailto:${MANUAL_BETA_CONTACT_EMAIL}?subject=${subject}&body=${body}`;
}
