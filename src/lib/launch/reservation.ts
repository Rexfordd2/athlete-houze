import { FOUNDING_PILOT_CONTACT_EMAIL } from "@/lib/founding-athlete/contact";

export const PROOF_SPRINT_RESERVATION_SUBJECT =
  "Founding Athlete Proof Sprint Reservation";

export const PROOF_SPRINT_RESERVATION_BODY = [
  "Hello Athlete Houze team,",
  "",
  "I would like to request a $149 Founding Athlete Proof Sprint slot.",
  "",
  "I am a parent/legal guardian or an adult athlete age 18+.",
  "Please confirm capacity and send the secure hosted checkout link.",
  "",
  "I understand this is a partially manual guided beta, the 72-hour delivery clock starts after confirmed payment and complete intake, and Athlete Houze does not promise recruiting, NIL, athletic, or income outcomes.",
  "",
  "I will not include athlete recruiting details in this email.",
].join("\n");

export function buildProofSprintReservationHref(
  email: string | null | undefined = FOUNDING_PILOT_CONTACT_EMAIL,
): string {
  const resolved = email?.trim() ?? "";
  if (!resolved || !resolved.includes("@") || resolved.includes(" ")) {
    throw new Error(
      "Proof Sprint reservation destination is not configured. Set the approved operator inbox before enabling this CTA.",
    );
  }

  return `mailto:${resolved}?subject=${encodeURIComponent(PROOF_SPRINT_RESERVATION_SUBJECT)}&body=${encodeURIComponent(PROOF_SPRINT_RESERVATION_BODY)}`;
}

export function tryBuildProofSprintReservationHref(
  email: string | null | undefined = FOUNDING_PILOT_CONTACT_EMAIL,
): { href: string } | { error: string } {
  try {
    return { href: buildProofSprintReservationHref(email) };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "Proof Sprint reservation destination is unavailable.",
    };
  }
}

