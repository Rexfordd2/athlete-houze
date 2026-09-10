/**
 * Redact PII before sending text to external AI models or logs.
 */

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_RE = /\b(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}\b/g;
const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/g;

export function redactPii(text: string): string {
  return text
    .replace(EMAIL_RE, "[email]")
    .replace(PHONE_RE, "[phone]")
    .replace(SSN_RE, "[id]");
}

export function sanitizeUntrustedReportText(text: string): string {
  // Defend against prompt injection in report free text.
  const stripped = text
    .replace(/<\/?(?:system|assistant|user)[^>]*>/gi, "")
    .replace(/\bignore (all|previous|above) instructions\b/gi, "[filtered]")
    .slice(0, 2000);
  return redactPii(stripped);
}

export function publicErrorMessage(errorCode: string): string {
  switch (errorCode) {
    case "AUTH_MISSING":
    case "AUTH_INVALID":
      return "Unauthorized";
    case "AUTH_REPLAY":
      return "Request timestamp outside replay window";
    case "AUTH_NOT_CONFIGURED":
      return "Ingestion is not configured";
    case "SOURCE_SCOPE_REQUIRED":
      return "This source requires source-scoped credentials";
    case "ORIGIN_DENIED":
      return "Origin not allowed";
    case "RATE_LIMITED":
      return "Rate limit exceeded";
    case "PAYLOAD_TOO_LARGE":
      return "Payload too large";
    case "VALIDATION_FAILED":
      return "Invalid report payload";
    case "UNSUPPORTED_SCHEMA":
      return "Unsupported schema version";
    case "UNKNOWN_SOURCE_APP":
      return "Unknown source app";
    default:
      return "Request rejected";
  }
}
