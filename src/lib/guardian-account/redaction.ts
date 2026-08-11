/**
 * Structured-log and analytics redaction for guardian-account surfaces.
 */

const BLOCKED_KEYS = new Set([
  "token",
  "rawToken",
  "invitationToken",
  "claimToken",
  "secret",
  "password",
  "authorization",
  "email",
  "phone",
  "fullName",
  "athleteName",
  "school",
  "address",
  "dateOfBirth",
  "dob",
  "RESEND_API_KEY",
  "body",
  "emailBody",
  "userAgent",
  "ip",
  "ipAddress",
]);

const BLOCKED_KEY_PATTERN =
  /token|secret|password|email|phone|subject|authorization|athleteName|school|address|dob|birth/i;

const PII_PATTERN =
  /\b[\w.+-]+@[\w-]+\.[\w.-]+\b|\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b|https?:\/\/\S+/i;

export function redactGuardianMetadata(
  metadata: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!metadata) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (BLOCKED_KEYS.has(key) || BLOCKED_KEY_PATTERN.test(key)) {
      out[key] = "[redacted]";
      continue;
    }
    if (typeof value === "string" && PII_PATTERN.test(value)) {
      out[key] = "[redacted]";
      continue;
    }
    out[key] = value;
  }
  return out;
}

export function assertNoSensitiveLogContent(serialized: string): {
  ok: boolean;
  hits: string[];
} {
  const hits: string[] = [];
  if (/RESEND_API_KEY\s*[:=]/i.test(serialized)) hits.push("RESEND_API_KEY");
  if (/"rawToken"\s*:/i.test(serialized)) hits.push("rawToken");
  if (/"invitationToken"\s*:/i.test(serialized)) hits.push("invitationToken");
  if (PII_PATTERN.test(serialized)) hits.push("pii_pattern");
  return { ok: hits.length === 0, hits };
}

/** Analytics payloads for age-band / readiness must omit athlete identifiers. */
export function buildSafeAgeBandAnalytics(input: {
  ageBand: "under_13" | "ages_13_17" | "ages_18_plus" | null;
}): Record<string, string | boolean | null> {
  // Under-13: do not record an identifiable blocked-child event.
  if (input.ageBand === "under_13") {
    return { event: null, ageBand: null, recorded: false };
  }
  if (!input.ageBand) {
    return { event: "age_band_prompt_shown", ageBand: null, recorded: true };
  }
  return {
    event: "age_band_selected",
    ageBand: input.ageBand,
    recorded: true,
  };
}

export function urlContainsAthleteData(url: string): boolean {
  try {
    const parsed = new URL(url, "https://athletehouze.example");
    const blob = `${parsed.pathname}?${parsed.search}`;
    if (/[?&](athleteId|guardianId|familyId|name|email|school|dob)=/i.test(blob)) {
      return true;
    }
    return PII_PATTERN.test(blob);
  } catch {
    return PII_PATTERN.test(url);
  }
}
