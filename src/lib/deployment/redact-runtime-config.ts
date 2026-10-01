import type { RedactedRuntimeConfig, SafeRuntimeConfig } from "./types";

const SECRET_KEY_PATTERN =
  /(?:DATABASE_URL|OPENAI_API_KEY|API_KEY|SECRET|TOKEN|PASSWORD|POSTGRES)/i;
const SECRET_VALUE_PATTERN =
  /(?:postgres(?:ql)?:\/\/|sk-[a-zA-Z0-9]{10,}|Bearer\s+[a-zA-Z0-9._-]{10,})/i;

export function redactRuntimeConfig(
  config: SafeRuntimeConfig,
): RedactedRuntimeConfig {
  return {
    ...config,
    validatedAt: new Date().toISOString(),
  };
}

export function containsSecretLeak(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "string") {
    return SECRET_VALUE_PATTERN.test(value);
  }
  if (Array.isArray(value)) {
    return value.some(containsSecretLeak);
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).some(
      ([key, nested]) =>
        SECRET_KEY_PATTERN.test(key) || containsSecretLeak(nested),
    );
  }
  return false;
}

export function assertNoSecretLeak(
  value: unknown,
  label = "payload",
): void {
  if (containsSecretLeak(value)) {
    throw new Error(`${label} contains secret-like values`);
  }
}

export function redactStringForLogs(input: string): string {
  return input
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[redacted-db-url]")
    .replace(/\bsk-[a-zA-Z0-9]{10,}\b/g, "[redacted-api-key]")
    .replace(
      /(?:DATABASE_URL|OPENAI_API_KEY)\s*=\s*\S+/gi,
      "[redacted-env]",
    );
}
