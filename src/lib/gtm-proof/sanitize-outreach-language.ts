import { sanitizePassportLanguage } from "@/lib/passport/sanitize-passport-language";

const GUARANTEE_PATTERNS = [
  /guaranteed\s+scholarship/i,
  /guaranteed\s+NIL/i,
  /guaranteed\s+offer/i,
  /guaranteed\s+followers/i,
  /guaranteed\s+money/i,
  /guaranteed\s+sponsor/i,
  /guarantee\s+.*\s+deal/i,
];

export interface SanitizeOutreachResult {
  text: string;
  hadUnsafeLanguage: boolean;
  rejected: boolean;
}

export function hasUnsafeGuaranteeLanguage(text: string): boolean {
  return GUARANTEE_PATTERNS.some((p) => p.test(text));
}

export function sanitizeOutreachLanguage(text: string): SanitizeOutreachResult {
  if (hasUnsafeGuaranteeLanguage(text)) {
    const { text: sanitized } = sanitizePassportLanguage(text);
    return {
      text: sanitized,
      hadUnsafeLanguage: true,
      rejected: hasUnsafeGuaranteeLanguage(sanitized),
    };
  }
  return { text, hadUnsafeLanguage: false, rejected: false };
}
