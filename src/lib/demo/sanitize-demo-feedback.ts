const EMAIL_PATTERN =
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_PATTERN =
  /\b(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}\b/g;
const DB_URL_PATTERN = /postgres(?:ql)?:\/\/[^\s]+/gi;
const HTTP_URL_WITH_CREDS =
  /(?:https?|mongodb):\/\/[^\s:@/]+:[^\s@/]+@[^\s]+/gi;
const API_KEY_PATTERN =
  /\b(?:sk-[a-zA-Z0-9]{10,}|Bearer\s+[a-zA-Z0-9._-]{10,})\b/gi;
const GENERIC_SECRET_PATTERN =
  /\b(?:api[_-]?key|secret|token|password)\s*[:=]\s*\S+/gi;

const PII_TEST_PATTERNS: readonly RegExp[] = [
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
  /\b(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}\b/,
  /postgres(?:ql)?:\/\/[^\s]+/i,
  /\b(?:sk-[a-zA-Z0-9]{10,}|Bearer\s+[a-zA-Z0-9._-]{10,})\b/i,
];

export interface SanitizeDemoFeedbackResult {
  sanitized: string;
  redacted: boolean;
  rejected: boolean;
  reason?: string;
}

function countRedactionMarkers(text: string): number {
  return (text.match(/\[redacted-/g) ?? []).length;
}

function matchesAnyPattern(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

export function sanitizeDemoFeedbackNote(note: string): SanitizeDemoFeedbackResult {
  let sanitized = note;
  let redacted = false;

  const replacements: Array<[RegExp, string]> = [
    [DB_URL_PATTERN, "[redacted-url]"],
    [HTTP_URL_WITH_CREDS, "[redacted-url]"],
    [API_KEY_PATTERN, "[redacted-secret]"],
    [GENERIC_SECRET_PATTERN, "[redacted-secret]"],
    [EMAIL_PATTERN, "[redacted-email]"],
    [PHONE_PATTERN, "[redacted-phone]"],
  ];

  for (const [pattern, marker] of replacements) {
    const next = sanitized.replace(pattern, marker);
    if (next !== sanitized) {
      redacted = true;
      sanitized = next;
    }
  }

  const meaningfulLength = sanitized
    .replace(/\[redacted-\w+\]/g, "")
    .replace(/\s+/g, " ")
    .trim().length;

  if (redacted && meaningfulLength < 8) {
    return {
      sanitized: "",
      redacted: true,
      rejected: true,
      reason: "Note is mostly sensitive content",
    };
  }

  if (countRedactionMarkers(sanitized) > 0 && meaningfulLength === 0) {
    return {
      sanitized: "",
      redacted: true,
      rejected: true,
      reason: "Note is mostly sensitive content",
    };
  }

  return { sanitized, redacted, rejected: false };
}

export function containsUnsanitizedFeedbackPii(note: string): boolean {
  return matchesAnyPattern(note, PII_TEST_PATTERNS);
}
