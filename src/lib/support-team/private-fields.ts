const PRIVATE_FIELD_PATTERN =
  /\b(?:parent|guardian|phone|address|email|ssn|social security|date of birth|dob|recovery plan|injury diagnosis|financial aid amount|family income)\b|\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

const COACH_BLOCKED_PAYLOAD_KEYS = new Set([
  "logisticalBarrier",
  "academicStability",
  "familyNote",
  "recoveryPrivate",
  "financialBarrier",
  "parentPhone",
  "parentEmail",
  "athletePrivate",
]);

export function scrubPrivateText(
  value: unknown,
  fallback = "Private details removed",
): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (PRIVATE_FIELD_PATTERN.test(trimmed)) return fallback;
  return trimmed;
}

export function filterPayloadForRole(
  role: "athlete" | "guardian" | "coach" | "trainer" | "operator",
  payload: Record<string, unknown>,
): Record<string, unknown> {
  if (role === "athlete" || role === "operator" || role === "guardian") {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(payload)) {
      out[key] = typeof value === "string" ? scrubPrivateText(value, value) : value;
    }
    return out;
  }

  if (role === "coach") {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(payload)) {
      if (COACH_BLOCKED_PAYLOAD_KEYS.has(key)) continue;
      if (typeof value === "string") {
        const scrubbed = scrubPrivateText(value);
        if (scrubbed === "Private details removed") continue;
        out[key] = scrubbed;
      } else {
        out[key] = value;
      }
    }
    return out;
  }

  // trainer — block family/academic private keys
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (
      key === "academicStability" ||
      key === "financialBarrier" ||
      key === "parentPhone" ||
      key === "parentEmail"
    ) {
      continue;
    }
    out[key] =
      typeof value === "string" ? scrubPrivateText(value, value) : value;
  }
  return out;
}

export function redactAuditPayload(
  input: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!input) return null;
  const blocked = new Set([
    "phone",
    "email",
    "parentPhone",
    "parentEmail",
    "dob",
    "dateOfBirth",
    "ssn",
    "shareToken",
    "rawToken",
    "token",
  ]);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    out[key] = blocked.has(key) ? "[redacted]" : value;
  }
  return out;
}
