const DEMO_MUTATION_SAFE_ERRORS = [
  "Action not found",
  "Action is already completed",
  "Action requires human review approval before completion",
  "Invalid status",
  "Invalid completion payload",
  "Invalid payload",
  "Unknown agent",
  "status is required",
  "Invalid request body",
  "Demo mutations are disabled in production",
] as const;

export class DemoMutationBlockedError extends Error {
  constructor() {
    super("Demo mutations are disabled in production");
    this.name = "DemoMutationBlockedError";
  }
}

export class DevHealthBlockedError extends Error {
  constructor() {
    super("Developer health diagnostics are disabled in production");
    this.name = "DevHealthBlockedError";
  }
}

export class DemoResetBlockedError extends Error {
  constructor() {
    super("Demo reset is disabled in this environment");
    this.name = "DemoResetBlockedError";
  }
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export function isDemoMutationsEnabled(): boolean {
  if (process.env.APP_ENV === "preview_readonly" || process.env.APP_ENV === "demo_readonly") {
    return false;
  }
  if (process.env.APP_ENV === "demo_writable") {
    return process.env.ENABLE_DEMO_MUTATIONS === "true";
  }
  return !isProduction() || process.env.ENABLE_DEMO_MUTATIONS === "true";
}

export function isDemoResetEnabled(): boolean {
  if (!isDemoMutationsEnabled()) {
    return false;
  }
  return process.env.ENABLE_DEMO_RESET === "true";
}

export function isDevHealthEnabled(): boolean {
  return !isProduction() || process.env.ENABLE_DEV_HEALTH === "true";
}

export function assertDemoMutationsAllowed(): void {
  if (!isDemoMutationsEnabled()) {
    throw new DemoMutationBlockedError();
  }
}

export function assertDemoResetAllowed(): void {
  if (!isDemoResetEnabled()) {
    throw new DemoResetBlockedError();
  }
}

export function assertDevHealthEnabled(): void {
  if (!isDevHealthEnabled()) {
    throw new DevHealthBlockedError();
  }
}

export function redactEnvVarNames(values: readonly string[]): string[] {
  if (!isProduction()) {
    return [...values];
  }
  return values.map(() => "[redacted]");
}

export function redactProductionError(
  error: unknown,
  fallback = "Operation failed",
): string {
  if (!isProduction()) {
    return error instanceof Error ? error.message : String(error);
  }

  const message = error instanceof Error ? error.message : fallback;
  if (DEMO_MUTATION_SAFE_ERRORS.some((safe) => message.includes(safe))) {
    return message;
  }

  if (
    /postgres|database|connection|ECONNREFUSED|ECONNRESET|timeout|DATABASE_URL/i.test(
      message,
    )
  ) {
    return fallback;
  }

  return message.replace(/\b[A-Z][A-Z0-9_]{2,}\b/g, "[config]");
}

/** Spec alias — redact errors returned to clients in production. */
export const redactErrorForClient = redactProductionError;

/** Spec alias — redact env variable names in client-facing status output. */
export function redactEnvStatusForClient(envStatus: {
  missing: readonly string[];
}): string[] {
  return redactEnvVarNames(envStatus.missing);
}

/** Spec alias */
export const assertDemoMutationAllowed = assertDemoMutationsAllowed;
/** Spec alias */
export const isDemoMutationAllowed = isDemoMutationsEnabled;
/** Spec alias */
export const isDevHealthAllowed = isDevHealthEnabled;