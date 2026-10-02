const SECRET_KEY = /secret|token|password|api[_-]?key|authorization|hmac|cookie|credential/i;
const SECRET_VALUE = /\b(sk-[A-Za-z0-9_\-]{8,}|pk_(test|live)_[A-Za-z0-9]+|Bearer\s+[A-Za-z0-9._\-]+)\b/g;

export function redactSecrets<T>(value: T): T {
  return redactValue(value) as T;
}

function redactValue(value: unknown): unknown {
  if (typeof value === "string") {
    return value.replace(SECRET_VALUE, "[redacted]");
  }
  if (Array.isArray(value)) return value.map(redactValue);
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SECRET_KEY.test(key) ? "[redacted]" : redactValue(child);
  }
  return out;
}

export function redactErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(SECRET_VALUE, "[redacted]").slice(0, 500);
}

export function logOperating(event: Record<string, unknown>): void {
  const safe = redactSecrets({
    component: "operating",
    at: new Date().toISOString(),
    ...event,
  });
  console.info(JSON.stringify(safe));
}
