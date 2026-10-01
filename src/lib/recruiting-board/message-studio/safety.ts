import { scanTextForBannedClaims } from "@/lib/athlete-houze/safety";
import {
  extractHttpUrls,
  isApprovedPassportShareUrl,
  isBlockedOutreachUrl,
  isPassportSharePath,
  isSafeHttpUrl,
} from "../safety-gates";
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
  /\bguaranteed\s+(?:scholarship|offer|spot|playing\s+time)\b/i,
  /\b(?:you|coach)\s+(?:already\s+)?(?:watched|reviewed)\s+(?:my\s+)?film\b/i,
  /\broster\s+spot\s+(?:is\s+)?(?:available|open|waiting)\b/i,
  /\bscholarship\s+(?:is\s+)?(?:available|waiting|guaranteed)\b/i,
  /\bwe\s+(?:spoke|talked|met)\s+(?:last|yesterday|earlier)\b/i,
  /\bwill\s+start\s+as\s+a\s+freshman\b/i,
  /\bguarantee(?:d)?\s+playing\s+time\b/i,
];

/** Awards / offers / interest claims that must appear in approved facts to be allowed. */
const UNSUPPORTED_ACHIEVEMENT_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /\ball[- ]?state\b/i, label: "Unverified award: All-State" },
  { re: /\ball[- ]?conference\b/i, label: "Unverified award: All-Conference" },
  { re: /\b(?:conference\s+)?mvp\b/i, label: "Unverified award: MVP" },
  {
    re: /\bscholarship\s+offers?\b/i,
    label: "Unverified scholarship offer claim",
  },
  {
    re: /\boffers?\s+from\s+(?:three|\d+|multiple|several)\b/i,
    label: "Unverified multi-offer claim",
  },
  {
    re: /\b(?:coach\s+\w+\s+)?(?:already\s+)?(?:told|said)\s+(?:me\s+)?(?:they\s+are\s+)?interested\b/i,
    label: "Unverified coach interest claim",
  },
  {
    re: /\burgent\s+need\s+at\s+(?:my\s+)?position\b/i,
    label: "Unverified roster-need claim",
  },
  {
    re: /\byou need (?:a |an )?(?:wr|rb|qb|te|db|lb|ol|dl|athlete)\b/i,
    label: "Unverified roster-need claim",
  },
  {
    re: /\b\d{3,4}\s+(?:receiving|rushing|passing)\s+yards?\b/i,
    label: "Unverified statistics claim",
  },
  {
    re: /\b\d{1,2}\s+tds?\b/i,
    label: "Unverified touchdown statistics",
  },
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

export function approvedFactStringsFromAthlete(athlete: {
  displayName?: string | null;
  position?: string | null;
  graduationYear?: string | null;
  gpaOrBand?: string | null;
  filmUrl?: string | null;
  profileUrl?: string | null;
  verifiedMeasurables?: readonly string[];
  verifiedAccomplishments?: readonly string[];
  selectedStrengths?: readonly string[];
} | null | undefined): string[] {
  if (!athlete) return [];
  return [
    athlete.displayName,
    athlete.position,
    athlete.graduationYear,
    athlete.gpaOrBand,
    athlete.filmUrl,
    athlete.profileUrl,
    ...(athlete.verifiedMeasurables ?? []),
    ...(athlete.verifiedAccomplishments ?? []),
    ...(athlete.selectedStrengths ?? []),
  ].filter((value): value is string => Boolean(value?.trim()));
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
  approvedPassportShareUrl?: string | null;
  /** Graph / Passport facts only. Athlete typing does not authorize measurables. */
  approvedFactStrings?: readonly string[];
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

  const invented = detectInventedFacts({
    revisedText: preview,
    approvedFactStrings: [...(input.approvedFactStrings ?? [])],
    athleteTypedText: "",
  });
  for (const issue of invented) {
    issues.push(issue);
  }

  const passportUrls = extractHttpUrls(preview).filter(
    (url) => isSafeHttpUrl(url) && isPassportSharePath(url),
  );
  for (const url of passportUrls) {
    if (!isApprovedPassportShareUrl(url, input.approvedPassportShareUrl)) {
      issues.push(
        "This draft includes a Passport link that is expired, revoked, unpublished, or not yours. Remove it or insert your current approved share.",
      );
      break;
    }
  }
  if (
    input.approvedPassportShareUrl &&
    passportUrls.length === 0
  ) {
    warnings.push(
      "You have an approved Passport share. Insert it if you want the coach to see that evidence view.",
    );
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

export function copiedOutcomeBlockedReason(input: {
  isPracticeDraft: boolean;
  parentReviewRequired: boolean;
  parentReviewStatus: string;
  safety: MessageSafetyResult;
}): string | null {
  if (input.isPracticeDraft) {
    return "Practice drafts cannot be copied as ready messages.";
  }
  if (
    input.parentReviewRequired &&
    input.parentReviewStatus !== "approved" &&
    input.parentReviewStatus !== "not_required"
  ) {
    return "Parent review is required before copying this message.";
  }
  if (!input.safety.ok) {
    return input.safety.issues[0] ?? "Remove unsupported claims before copying.";
  }
  return null;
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

  for (const entry of UNSUPPORTED_ACHIEVEMENT_PATTERNS) {
    if (!entry.re.test(input.revisedText)) continue;
    // Allow only when the same language already exists in approved/athlete text.
    const matched = input.revisedText.match(entry.re);
    const token = matched?.[0]?.toLowerCase() ?? "";
    if (token && haystack.includes(token)) continue;
    // Broader: if any approved fact mentions awards/offers, skip
    if (
      /award|all-state|mvp|offer|scholarship|interested|yards|td/i.test(haystack) &&
      token &&
      haystack.includes(token.replace(/\s+/g, " "))
    ) {
      continue;
    }
    invented.push(entry.label);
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
