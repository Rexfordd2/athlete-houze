import type { EligibilityEvidence } from "./lifecycle";

/**
 * Eligibility for a Proof Sprint case, decided from saved records only.
 * The timestamps returned are the times those records were saved. Opening a
 * case or confirming eligibility never invents an intake or consent time.
 */

export interface EligibilityAthleteFact {
  id: string;
  displayName: string;
  classification: string;
  gradYear: number;
  primarySport: string | null;
  positionCode: string | null;
}

export interface EligibilityHolderFact {
  userId: string;
  relationshipType: "athlete_self" | "guardian";
  accountActive: boolean;
}

export interface EligibilityConsentFact {
  userId: string;
  documentType: string | null;
  policyVersion: string;
  termsVersion: string | null;
  youthPath: boolean;
  guardianAcknowledged: boolean;
  athleteId: string | null;
  createdAt: string;
}

export interface EligibilityFacts {
  athlete: EligibilityAthleteFact | null;
  isDemoAthlete: boolean;
  holders: EligibilityHolderFact[];
  consents: EligibilityConsentFact[];
  /** Earliest saved Opportunity Scan / Recruiting Board session for this athlete. */
  firstSession: { id: string; createdAt: string } | null;
}

export interface LegalVersions {
  ready: boolean;
  privacyVersion: string;
  termsVersion: string;
}

export type EligibilityResult =
  | { eligible: true; evidence: EligibilityEvidence; sessionId: string; youth: boolean }
  | { eligible: false; reasons: string[]; youth: boolean };

const MINIMUM_AGE_GRAD_YEAR_OFFSET = 6;

function latest(values: readonly string[]): string {
  return values.reduce((a, b) => (new Date(a).getTime() >= new Date(b).getTime() ? a : b));
}

function currentAcknowledgementTimes(
  consents: readonly EligibilityConsentFact[],
  userId: string,
  legal: LegalVersions,
): { privacyAt: string; termsAt: string } | null {
  const own = consents.filter((row) => row.userId === userId);
  const privacy = own.filter(
    (row) =>
      (row.documentType === "privacy" && row.policyVersion === legal.privacyVersion) ||
      (row.documentType === null &&
        row.policyVersion === legal.privacyVersion &&
        row.termsVersion === legal.termsVersion),
  );
  const terms = own.filter(
    (row) =>
      (row.documentType === "terms" && row.policyVersion === legal.termsVersion) ||
      (row.documentType === null &&
        row.policyVersion === legal.privacyVersion &&
        row.termsVersion === legal.termsVersion),
  );
  if (privacy.length === 0 || terms.length === 0) return null;
  return {
    privacyAt: latest(privacy.map((row) => row.createdAt)),
    termsAt: latest(terms.map((row) => row.createdAt)),
  };
}

export function evaluateEligibility(
  facts: EligibilityFacts,
  legal: LegalVersions,
  now = new Date(),
): EligibilityResult {
  const reasons: string[] = [];
  const athlete = facts.athlete;
  if (!athlete || facts.isDemoAthlete) {
    return { eligible: false, reasons: ["This athlete record cannot hold a Proof Sprint case."], youth: false };
  }
  if (!legal.ready) reasons.push("Current privacy and terms documents are not configured.");

  const calendarYear = now.getUTCFullYear();
  const youthConsent = facts.consents.some(
    (row) => row.athleteId === athlete.id && row.youthPath,
  );
  const youth = athlete.classification === "high_school" || youthConsent;
  if (athlete.gradYear >= calendarYear + MINIMUM_AGE_GRAD_YEAR_OFFSET) {
    reasons.push("The Proof Sprint is not available for athletes under 13.");
  }

  if ((athlete.primarySport ?? "").toLowerCase() !== "football") {
    reasons.push("The Proof Sprint is football-only. The saved primary sport is not football.");
  }
  if (!athlete.positionCode?.trim()) reasons.push("Save the athlete's football position.");
  if (!facts.firstSession) {
    reasons.push("Save the Opportunity Scan to this athlete so a Recruiting Board exists.");
  }

  const activeHolders = facts.holders.filter((holder) => holder.accountActive);
  const candidates = youth
    ? activeHolders.filter((holder) => holder.relationshipType === "guardian")
    : activeHolders;
  if (candidates.length === 0) {
    reasons.push(
      youth
        ? "A parent or legal guardian must be linked to this athlete and take part."
        : "An active athlete or guardian account must own this athlete.",
    );
  }

  let consent: { at: string; userId: string } | null = null;
  for (const holder of candidates) {
    // For a minor the holder is a linked guardian, so that relationship plus the
    // guardian's own current acknowledgements is the guardian authorization.
    const acks = currentAcknowledgementTimes(facts.consents, holder.userId, legal);
    if (!acks) continue;
    const at = latest([acks.privacyAt, acks.termsAt]);
    if (!consent || new Date(at).getTime() < new Date(consent.at).getTime()) {
      consent = { at, userId: holder.userId };
    }
  }
  if (candidates.length > 0 && !consent) {
    reasons.push(
      youth
        ? "The linked guardian has not saved the current privacy and terms acknowledgements."
        : "The current privacy and terms acknowledgements are not saved.",
    );
  }

  if (reasons.length > 0 || !consent || !facts.firstSession) {
    return { eligible: false, reasons, youth };
  }

  return {
    eligible: true,
    youth,
    sessionId: facts.firstSession.id,
    evidence: {
      basis: youth ? "guardian_for_youth" : "adult_athlete",
      intakeCompletedAt: new Date(facts.firstSession.createdAt).toISOString(),
      consentCompletedAt: new Date(consent.at).toISOString(),
      intakeSummary: `Football ${athlete.positionCode}, class of ${athlete.gradYear}. Opportunity Scan saved to the athlete record.`,
      consentSummary: youth
        ? "Linked parent or guardian saved the current privacy and terms acknowledgements."
        : "Account holder saved the current privacy and terms acknowledgements.",
    },
  };
}
