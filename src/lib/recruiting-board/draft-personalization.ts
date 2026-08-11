import { scanTextForBannedClaims } from "@/lib/athlete-houze/safety";
import { isBlockedOutreachUrl } from "./safety-gates";

export const DRAFT_COPY_ONLY_WARNING =
  "Copy only. Athlete Houze does not send messages for you.";

export const PERSONALIZATION_CHECKLIST = [
  {
    id: "verified_source",
    label: "I verified the source URL.",
  },
  {
    id: "coach_name",
    label: "I added the coach/program name.",
  },
  {
    id: "fit_sentence",
    label: "I added one sentence about why this program fits me.",
  },
  {
    id: "film_link",
    label: "I checked my film link.",
  },
  {
    id: "no_guarantees",
    label: "I removed anything that sounds guaranteed or exaggerated.",
  },
] as const;

export type PersonalizationCheckId = (typeof PERSONALIZATION_CHECKLIST)[number]["id"];

export type PersonalizationCheckState = Record<PersonalizationCheckId, boolean>;

export function createEmptyPersonalizationChecks(): PersonalizationCheckState {
  return {
    verified_source: false,
    coach_name: false,
    fit_sentence: false,
    film_link: false,
    no_guarantees: false,
  };
}

export function isPersonalizationChecklistComplete(
  checks: PersonalizationCheckState,
): boolean {
  return PERSONALIZATION_CHECKLIST.every((item) => checks[item.id]);
}

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_PATTERN = /\b(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}\b/;
const URL_PATTERN = /(?:https?:\/\/|mailto:|tel:|sms:|smsto:)[^\s]+/gi;

export interface DraftCopySafetyResult {
  ok: boolean;
  issues: string[];
  bannedClaims: string[];
}

export function validateEditedDraftForCopy(text: string): DraftCopySafetyResult {
  const issues: string[] = [];
  const trimmed = text.trim();

  if (!trimmed) {
    issues.push("Add your draft text before copying.");
  }

  const bannedClaims = scanTextForBannedClaims(text);
  if (bannedClaims.length > 0) {
    issues.push("Remove guarantee or exaggerated language before copying.");
  }

  if (EMAIL_PATTERN.test(text)) {
    issues.push("Remove email addresses from your draft.");
  }

  if (PHONE_PATTERN.test(text)) {
    issues.push("Remove phone numbers from your draft.");
  }

  const urlMatches = text.match(URL_PATTERN) ?? [];
  for (const url of urlMatches) {
    if (isBlockedOutreachUrl(url)) {
      issues.push("Remove mailto, phone, or SMS links from your draft.");
      break;
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    bannedClaims,
  };
}

export function formatDraftForEditing(subject: string, body: string): string {
  return `Subject: ${subject}\n\n${body}`;
}

export function canCopyPersonalizedDraft(input: {
  outreachUnlocked: boolean;
  checks: PersonalizationCheckState;
  editedText: string;
}): boolean {
  if (!input.outreachUnlocked) return false;
  if (!isPersonalizationChecklistComplete(input.checks)) return false;
  return validateEditedDraftForCopy(input.editedText).ok;
}
