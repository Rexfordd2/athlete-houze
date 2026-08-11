/**
 * Worker-safe access to the Cloudflare Workers AI binding and string vars.
 *
 * OpenNext does not expose `env.AI` via `process.env`. Bindings must be read
 * through `getCloudflareContext()` from `@opennextjs/cloudflare`.
 *
 * String vars are normally copied into process.env by OpenNext init; we also
 * backfill AI-related vars from the Worker env when missing so provider
 * selection cannot silently fall back to mock on preview.
 *
 * Tests may inject a fake binding with `setWorkersAiBindingForTests`.
 */

/** Minimal Workers AI binding surface used by Athlete Houze. */
export type WorkersAiBinding = {
  run(
    model: string,
    inputs: Record<string, unknown>,
    options?: Record<string, unknown>,
  ): Promise<unknown>;
};

const AI_ENV_KEYS = [
  "AI_PROVIDER",
  "STRICT_AI_PROVIDER",
  "WORKERS_AI_PRIMARY_MODEL",
  "WORKERS_AI_FAST_MODEL",
  "WORKERS_AI_REASONING_MODEL",
  "WORKERS_AI_TIMEOUT_MS",
  "WORKERS_AI_MAX_RETRIES",
  "APP_ENV",
] as const;

let testOverride: WorkersAiBinding | null | undefined;
let envBackfillAttempted = false;

/** Test-only: inject or clear the AI binding. Pass `null` to simulate missing. */
export function setWorkersAiBindingForTests(
  binding: WorkersAiBinding | null | undefined,
): void {
  testOverride = binding;
}

export function resetWorkersAiBindingForTests(): void {
  testOverride = undefined;
  envBackfillAttempted = false;
}

/**
 * Copy AI-related Worker string vars into process.env when absent.
 * Never overwrites an already-set value. Never logs values.
 */
export async function ensureWorkersAiEnvVars(): Promise<void> {
  if (envBackfillAttempted) return;
  envBackfillAttempted = true;

  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const context = await getCloudflareContext({ async: true });
    const env = context?.env as Record<string, unknown> | undefined;
    if (!env || typeof env !== "object") return;

    for (const key of AI_ENV_KEYS) {
      const current = process.env[key]?.trim();
      if (current) continue;
      const value = env[key];
      if (typeof value === "string" && value.trim()) {
        process.env[key] = value.trim();
      }
    }
  } catch {
    // Local Node / missing OpenNext context — leave process.env unchanged.
  }
}

/**
 * Resolve the Workers AI binding for the current request/runtime.
 * Returns null when the binding is unavailable (Node local, missing config).
 */
export async function resolveWorkersAiBinding(): Promise<WorkersAiBinding | null> {
  if (testOverride !== undefined) {
    return testOverride;
  }

  await ensureWorkersAiEnvVars();

  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const context = await getCloudflareContext({ async: true });
    const ai = context?.env?.AI;
    if (ai && typeof ai.run === "function") {
      return ai;
    }
    return null;
  } catch {
    return null;
  }
}

export function isWorkersAiBindingPresent(
  binding: WorkersAiBinding | null | undefined,
): binding is WorkersAiBinding {
  return Boolean(binding && typeof binding.run === "function");
}
