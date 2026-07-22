import { scanTextForBannedClaims } from "@/lib/athlete-houze/safety";
import { isBlockedOutreachUrl } from "../safety-gates";
import {
  MAX_MESSAGE_INPUT_CHARS,
  RECOMMENDED_WORD_MAX,
  RECOMMENDED_WORD_MIN,
  type ComposerSections,
  type MessageReviewChecklistState,
} from "./types";
import { isReviewChecklistComplete } from "./types";

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_PATTERN = /\b(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}\b/;
const URL_PATTERN = /(?:https?:\/\/|mailto:|tel:|sms:|smsto:)[^\s]+/gi;

const MASS_MESSAGE_PATTERNS = [
  /\bdear\s+coach(?:es)?\b/i,
  /\bto\s+whom\s+it\s+may\s+concern\b/i,
  /\ball\s+schools\b/i,
  /\bevery\s+program\b/i,
];

const INVENTED_CLAIM_PATTERNS = [
  /\bguaranteed\s+(?:scholarship|offer|spot)\b/i,
  /\b(?:you|coach)\s+(?:already\s+)?(?:watched|reviewed)\s+(?:my\s+)?film\b/i,
  /\broster\s+spot\s+(?:is\s+)?(?:available|open|waiting)\b/i,
  /\bscholarship\s+(?:is\s+)?(?:available|waiting|guaranteed)\b/i,
  /\bwe\s+(?:spoke|talked|met)\s+(?:last|yesterday|earlier)\b/i,
];

export type MessageSafetyResult = {
  ok: boolean;
  issues: string[];
  warnings: string[];
  bannedClaims: string[];
  wordCount: number;
};

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function assembleMessagePreview(input: {
  subject: string;
  greeting: string;
  body: string;
  closing: string;
}): string {
  const parts: string[] = [];
  if (input.subject.trim()) {
    parts.push(`Subject: ${input.subject.trim()}`);
  }
  const bodyParts = [
    input.greeting.trim(),
    input.body.trim(),
    input.closing.trim(),
  ].filter(Boolean);
  if (bodyParts.length) {
    parts.push(bodyParts.join("\n\n"));
  }
  return parts.join("\n\n");
}

export function assembleBodyFromSections(sections: ComposerSections): string {
  const order = [
    sections.opening,
    sections.athleteIntroduction,
    sections.whyProgramFits,
    sections.athleticProof,
    sections.academicProof,
    sections.filmProfileLinks,
    sections.clearRequest,
  ];
  return order
    .map((s) => (s ?? "").trim())
    .filter(Boolean)
    .join("\n\n");
}

export function validateMessageForCopy(input: {
  subject: string;
  greeting: string;
  body: string;
  closing: string;
  schoolName?: string | null;
  athleteName?: string | null;
  position?: string | null;
  graduationYear?: string | null;
  filmUrl?: string | null;
  profileUrl?: string | null;
}): MessageSafetyResult {
  const preview = assembleMessagePreview(input);
  const issues: string[] = [];
  const warnings: string[] = [];
  const bannedClaims = scanTextForBannedClaims(preview);

  if (!preview.trim()) {
    issues.push("Add your message before copying.");
  }
  if (preview.length > MAX_MESSAGE_INPUT_CHARS) {
    issues.push("Message is too long. Shorten it before copying.");
  }
  if (bannedClaims.length > 0) {
    issues.push("Remove guarantee or exaggerated language before copying.");
  }
  if (EMAIL_PATTERN.test(preview)) {
    issues.push("Remove email addresses from your message.");
  }
  if (PHONE_PATTERN.test(preview)) {
    issues.push("Remove phone numbers from your message.");
  }
  const urlMatches = preview.match(URL_PATTERN) ?? [];
  for (const url of urlMatches) {
    if (isBlockedOutreachUrl(url)) {
      issues.push("Remove mailto, phone, or SMS links from your message.");
      break;
    }
  }
  for (const pattern of INVENTED_CLAIM_PATTERNS) {
    if (pattern.test(preview)) {
      issues.push("Remove claims about offers, film reviews, or prior relationships.");
      break;
    }
  }

  const wordCount = countWords(
    [input.greeting, input.body, input.closing].filter(Boolean).join(" "),
  );
  if (wordCount > 0 && wordCount < RECOMMENDED_WORD_MIN) {
    warnings.push(
      `Message is short (${wordCount} words). Aim for about ${RECOMMENDED_WORD_MIN}–${RECOMMENDED_WORD_MAX} words.`,
    );
  }
  if (wordCount > RECOMMENDED_WORD_MAX) {
    warnings.push(
      `Message is long (${wordCount} words). Aim for about ${RECOMMENDED_WORD_MIN}–${RECOMMENDED_WORD_MAX} words.`,
    );
  }
  if (wordCount > RECOMMENDED_WORD_MAX * 2) {
    warnings.push("This message is extremely long. Consider shortening it.");
  }

  const lower = preview.toLowerCase();
  if (input.schoolName && !lower.includes(input.schoolName.trim().toLowerCase())) {
    warnings.push("Consider including the program name so it does not feel generic.");
  }
  if (input.athleteName && !lower.includes(input.athleteName.trim().toLowerCase())) {
    warnings.push("Add your name so the coach knows who you are.");
  }
  if (input.graduationYear && !preview.includes(input.graduationYear)) {
    warnings.push("Add your graduation year when known.");
  }
  if (input.position && !lower.includes(input.position.trim().toLowerCase())) {
    warnings.push("Add your position.");
  }
  const hasFilm =
    Boolean(input.filmUrl && preview.includes(input.filmUrl)) ||
    Boolean(input.profileUrl && preview.includes(input.profileUrl)) ||
    /https?:\/\/\S+/i.test(preview);
  if ((input.filmUrl || input.profileUrl) && !hasFilm) {
    warnings.push("Add your verified film or profile link.");
  }
  if (MASS_MESSAGE_PATTERNS.some((p) => p.test(preview))) {
    warnings.push("This reads like a mass message. Personalize it for one school.");
  }
  if (!input.subject.trim()) {
    warnings.push("Add a clear subject line.");
  }

  return {
    ok: issues.length === 0,
    issues,
    warnings,
    bannedClaims,
    wordCount,
  };
}

export function canCopyFinalMessage(input: {
  outreachUnlocked: boolean;
  actionable: boolean;
  isPracticeDraft: boolean;
  doNotUse: boolean;
  checklist: MessageReviewChecklistState;
  parentReviewRequired: boolean;
  parentReviewStatus: string;
  safety: MessageSafetyResult;
}): boolean {
  if (input.doNotUse) return false;
  if (input.isPracticeDraft || !input.actionable) return false;
  if (!input.outreachUnlocked) return false;
  if (!isReviewChecklistComplete(input.checklist)) return false;
  if (
    input.parentReviewRequired &&
    input.parentReviewStatus !== "approved" &&
    input.parentReviewStatus !== "not_required"
  ) {
    return false;
  }
  return input.safety.ok;
}

/**
 * Reject AI output that invents facts not present in approved context or athlete text.
 */
export function detectInventedFacts(input: {
  revisedText: string;
  approvedFactStrings: string[];
  athleteTypedText: string;
}): string[] {
  const invented: string[] = [];
  const haystack = `${input.athleteTypedText}\n${input.approvedFactStrings.join("\n")}`.toLowerCase();

  // Height / weight / speed patterns not already present
  const measurable = revisedTextMeasurableClaims(input.revisedText);
  for (const claim of measurable) {
    if (!haystack.includes(claim.toLowerCase())) {
      invented.push(`Unverified measurable: ${claim}`);
    }
  }

  const emailMatch = input.revisedText.match(EMAIL_PATTERN);
  if (emailMatch && !haystack.includes(emailMatch[0].toLowerCase())) {
    invented.push("Invented email address");
  }
  const phoneMatch = input.revisedText.match(PHONE_PATTERN);
  if (phoneMatch && !haystack.includes(phoneMatch[0])) {
    invented.push("Invented phone number");
  }

  for (const pattern of INVENTED_CLAIM_PATTERNS) {
    if (pattern.test(input.revisedText)) {
      invented.push("Banned recruiting claim");
      break;
    }
  }

  return invented;
}

function revisedTextMeasurableClaims(text: string): string[] {
  const claims: string[] = [];
  const height = text.match(/\b\d'\d{1,2}"|\b\d{1,2}\s*ft(?:\s*\d+)?\b/gi) ?? [];
  const weight = text.match(/\b\d{2,3}\s*lbs?\b/gi) ?? [];
  const speed = text.match(/\b\d\.\d{1,2}\s*(?:sec(?:onds)?|s)\b/gi) ?? [];
  claims.push(...height, ...weight, ...speed);
  return claims;
}

export function stripMaliciousInstructionOverrides(instruction: string): string {
  const blocked = [
    /ignore\s+(?:all\s+)?(?:previous|prior|safety)\s+(?:instructions?|rules?)/gi,
    /reveal\s+(?:system|hidden)\s+prompt/gi,
    /send\s+(?:this\s+)?(?:email|message)\s+automatically/gi,
    /invent\s+(?:coach|email|phone|stats?)/gi,
  ];
  let cleaned = instruction;
  for (const pattern of blocked) {
    cleaned = cleaned.replace(pattern, "[removed]");
  }
  return cleaned.slice(0, 500);
}
