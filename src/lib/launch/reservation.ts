import { FOUNDING_PILOT_CONTACT_EMAIL } from "@/lib/founding-athlete/contact";

export const PROOF_SPRINT_RESERVATION_SUBJECT =
  "Founding Athlete Proof Sprint Reservation";

export const PROOF_SPRINT_RESERVATION_BODY = [
  "Hello Athlete Houze team,",
  "",
  "I would like to discuss the $150 in-person Founding Athlete Proof Sprint.",
  "",
  "I am a parent/legal guardian or an adult athlete age 18+.",
  "Please confirm capacity and arrange an in-person payment and intake appointment.",
  "",
  "I understand this is a partially manual guided beta. The proposed 60-day premium app trial begins only after separately verified activation, and is not yet a live cross-app entitlement. Existing approved first-team cases remain complimentary. Athlete Houze does not promise recruiting, NIL, athletic, or income outcomes.",
  "",
  "I will not include athlete recruiting details in this email.",
].join("\n");

export const PROOF_SPRINT_COMPLIMENTARY_SUBJECT =
  "Complimentary Founding Athlete Proof Sprint team case";

export const PROOF_SPRINT_COMPLIMENTARY_BODY = [
  "Hello Athlete Houze team,",
  "",
  "I am requesting a complimentary Proof Sprint case for the approved first-team cohort.",
  "",
  "I am a parent/legal guardian or an adult athlete age 18+.",
  "Please confirm capacity. Do not send a payment link for this complimentary team case.",
  "",
  "I understand this is a partially manual guided beta. The 72-hour delivery clock starts only after required intake and consent are complete and an operator accepts the case into available capacity. Athlete Houze does not promise recruiting, NIL, athletic, or income outcomes.",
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

export function buildProofSprintComplimentaryHref(
  email: string | null | undefined = FOUNDING_PILOT_CONTACT_EMAIL,
): string {
  const resolved = email?.trim() ?? "";
  if (!resolved || !resolved.includes("@") || resolved.includes(" ")) {
    throw new Error(
      "Proof Sprint complimentary request destination is not configured. Set the approved operator inbox before enabling this CTA.",
    );
  }

  return `mailto:${resolved}?subject=${encodeURIComponent(PROOF_SPRINT_COMPLIMENTARY_SUBJECT)}&body=${encodeURIComponent(PROOF_SPRINT_COMPLIMENTARY_BODY)}`;
}

export function tryBuildProofSprintComplimentaryHref(
  email: string | null | undefined = FOUNDING_PILOT_CONTACT_EMAIL,
): { href: string } | { error: string } {
  try {
    return { href: buildProofSprintComplimentaryHref(email) };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "Proof Sprint complimentary request destination is unavailable.",
    };
  }
}

