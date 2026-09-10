/**
 * Data-to-message claim ledger — maps factual sentences to evidence IDs.
 */

import type { AthleteMessageContext, TargetMessageContext } from "./types";
import type { RecruitFitBrief } from "./fit-intelligence";

export type ClaimSafetyStatus = "verified" | "athlete_supplied" | "subjective" | "unsupported" | "blocked";

export interface MessageClaim {
  sentenceId: string;
  sentence: string;
  athleteEvidenceIds: string[];
  programEvidenceIds: string[];
  verified: boolean;
  athleteSupplied: boolean;
  subjective: boolean;
  safetyStatus: ClaimSafetyStatus;
}

export interface ClaimLedger {
  claims: MessageClaim[];
  factsUsedReadable: string[];
  unsupportedSentences: string[];
  blockedSentences: string[];
}

const BLOCKED_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /\bguarante(?:e|ed)\b/i, label: "guarantee language" },
  { re: /\bscholarship (?:offer|guaranteed)\b/i, label: "scholarship guarantee" },
  { re: /\bplaying time (?:guaranteed|promised)\b/i, label: "playing time guarantee" },
  { re: /\byou need (?:a |an )?(?:wr|rb|qb|db|lb|ol|dl)/i, label: "invented roster need" },
  { re: /\bcoach (?:\w+ )?(?:told|said|emailed|called|interested)\b/i, label: "fake coach interest" },
  { re: /\bathlete houze (?:contacted|emailed|sent)\b/i, label: "platform sent claim" },
];

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function includesAny(haystack: string, needles: Array<string | null | undefined>): boolean {
  const lower = haystack.toLowerCase();
  return needles.some((n) => n && lower.includes(n.toLowerCase()));
}

const NUMERIC_CLAIM_RE =
  /\b(\d+(?:\.\d+)?)\s*(seconds?|s|in(?:ches)?|lbs?|pounds?|gpa|%|yards?|yds?|games?)\b/gi;

function normalizeUnit(unit: string): string {
  const lower = unit.toLowerCase();
  if (lower.startsWith("second") || lower === "s") return "s";
  if (lower.startsWith("in")) return "in";
  if (lower.startsWith("lb") || lower.startsWith("pound")) return "lb";
  if (lower.startsWith("yard") || lower === "yds") return "yd";
  return lower;
}

function extractNumericClaims(sentence: string): Array<{ value: string; unit: string }> {
  const claims: Array<{ value: string; unit: string }> = [];
  const re = new RegExp(NUMERIC_CLAIM_RE);
  let match: RegExpExecArray | null;
  while ((match = re.exec(sentence)) !== null) {
    claims.push({ value: match[1]!, unit: normalizeUnit(match[2]!) });
  }
  return claims;
}

function measurableSupportsClaim(
  measurables: readonly string[],
  claim: { value: string; unit: string },
): boolean {
  return measurables.some((item) => {
    const lower = item.toLowerCase();
    return lower.includes(claim.value) && lower.includes(claim.unit);
  });
}

/**
 * Build an internal claim ledger for a message draft using known evidence only.
 * A known name in a sentence does not validate an invented statistic in the same sentence.
 */
export function buildClaimLedger(input: {
  subject: string;
  body: string;
  greeting?: string;
  closing?: string;
  athlete: AthleteMessageContext;
  target: TargetMessageContext;
  fit?: RecruitFitBrief | null;
}): ClaimLedger {
  const full = [input.subject, input.greeting, input.body, input.closing]
    .filter(Boolean)
    .join("\n");
  const sentences = splitSentences(full);
  const claims: MessageClaim[] = [];
  const factsUsed = new Set<string>();
  const unsupported: string[] = [];
  const blocked: string[] = [];

  sentences.forEach((sentence, index) => {
    const athleteIds: string[] = [];
    const programIds: string[] = [];
    let subjective = false;
    let athleteSupplied = false;
    let verified = false;
    let safetyStatus: ClaimSafetyStatus = "subjective";

    const blockedHit = BLOCKED_PATTERNS.find((p) => p.re.test(sentence));
    if (blockedHit) {
      blocked.push(sentence);
      claims.push({
        sentenceId: `s${index + 1}`,
        sentence,
        athleteEvidenceIds: [],
        programEvidenceIds: [],
        verified: false,
        athleteSupplied: false,
        subjective: false,
        safetyStatus: "blocked",
      });
      return;
    }

    const numericClaims = extractNumericClaims(sentence);
    const unsupportedNumeric = numericClaims.filter(
      (claim) => !measurableSupportsClaim(input.athlete.verifiedMeasurables, claim),
    );
    if (unsupportedNumeric.length > 0) {
      unsupported.push(sentence);
      claims.push({
        sentenceId: `s${index + 1}`,
        sentence,
        athleteEvidenceIds: [],
        programEvidenceIds: [],
        verified: false,
        athleteSupplied: false,
        subjective: false,
        safetyStatus: "unsupported",
      });
      return;
    }

    if (includesAny(sentence, [input.athlete.displayName])) {
      athleteIds.push("display_name");
      factsUsed.add(`Name: ${input.athlete.displayName}`);
    }
    if (includesAny(sentence, [input.athlete.position])) {
      athleteIds.push("position");
      factsUsed.add(`Position: ${input.athlete.position}`);
    }
    if (includesAny(sentence, [input.athlete.graduationYear])) {
      athleteIds.push("graduation_year");
      factsUsed.add(`Graduation year: ${input.athlete.graduationYear}`);
    }
    if (includesAny(sentence, [input.athlete.actualLocation, input.athlete.state])) {
      athleteIds.push("state");
      factsUsed.add(`Location: ${input.athlete.actualLocation ?? input.athlete.state}`);
    }
    if (includesAny(sentence, [input.athlete.gpaOrBand])) {
      athleteIds.push("gpa");
      factsUsed.add(`GPA: ${input.athlete.gpaOrBand}`);
    }
    if (includesAny(sentence, [input.athlete.filmUrl])) {
      athleteIds.push("film_url");
      factsUsed.add("Film link");
    }
    if (includesAny(sentence, [input.athlete.profileUrl])) {
      athleteIds.push("profile_url");
      factsUsed.add("Profile link");
    }
    if (includesAny(sentence, [input.athlete.approvedPassportShareUrl])) {
      athleteIds.push("passport_share");
      factsUsed.add("Passport share");
    }
    if (includesAny(sentence, [input.target.schoolName])) {
      programIds.push("school_name");
      factsUsed.add(`School: ${input.target.schoolName}`);
    }
    if (includesAny(sentence, [input.target.readableLevel])) {
      programIds.push("level");
      factsUsed.add(`Level: ${input.target.readableLevel}`);
    }
    if (
      input.target.verifiedFitExplanation &&
      sentence.length > 20 &&
      input.target.verifiedFitExplanation
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 4)
        .some((w) => sentence.toLowerCase().includes(w))
    ) {
      programIds.push("fit");
      factsUsed.add("Verified fit explanation");
    }

    if (/\bi believe\b|\bi feel\b|\bi hope\b|\binterested\b/i.test(sentence)) {
      subjective = true;
      athleteSupplied = true;
    }

    if (
      /player[- ]development|scheme|air raid|west coast|spread|3-4|4-3/i.test(sentence) &&
      !input.fit?.programEvidence.some((e) =>
        /development|scheme|system/i.test(e.label + e.value),
      )
    ) {
      unsupported.push(sentence);
      safetyStatus = "unsupported";
    } else if (athleteIds.length + programIds.length > 0) {
      const identityOnly =
        programIds.length === 0 &&
        athleteIds.every((id) =>
          ["display_name", "position", "graduation_year", "state"].includes(id),
        );
      verified =
        numericClaims.length > 0 ||
        athleteIds.includes("gpa") ||
        athleteIds.includes("film_url") ||
        programIds.includes("fit") ||
        programIds.includes("level");
      if (identityOnly && numericClaims.length === 0) {
        verified = false;
        safetyStatus = "athlete_supplied";
      } else {
        safetyStatus = verified ? "verified" : subjective ? "subjective" : "athlete_supplied";
      }
      athleteSupplied = athleteSupplied || athleteIds.length > 0;
    } else if (subjective) {
      safetyStatus = "subjective";
      athleteSupplied = true;
    } else if (
      /https?:\/\//i.test(sentence) &&
      !includesAny(sentence, [
        input.athlete.filmUrl,
        input.athlete.profileUrl,
        input.athlete.approvedPassportShareUrl,
        input.target.destinationUrl,
      ])
    ) {
      unsupported.push(sentence);
      safetyStatus = "unsupported";
    }

    claims.push({
      sentenceId: `s${index + 1}`,
      sentence,
      athleteEvidenceIds: athleteIds,
      programEvidenceIds: programIds,
      verified,
      athleteSupplied,
      subjective,
      safetyStatus,
    });
  });

  return {
    claims,
    factsUsedReadable: [...factsUsed],
    unsupportedSentences: unsupported,
    blockedSentences: blocked,
  };
}
