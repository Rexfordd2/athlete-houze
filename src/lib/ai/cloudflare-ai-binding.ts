/**
 * Worker-safe access to the Cloudflare Workers AI binding.
 *
 * OpenNext does not expose `env.AI` via `process.env`. Bindings must be read
 * through `getCloudflareContext()` from `@opennextjs/cloudflare`.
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

let testOverride: WorkersAiBinding | null | undefined;

/** Test-only: inject or clear the AI binding. Pass `null` to simulate missing. */
export function setWorkersAiBindingForTests(
  binding: WorkersAiBinding | null | undefined,
): void {
  testOverride = binding;
}

export function resetWorkersAiBindingForTests(): void {
  testOverride = undefined;
}

/**
 * Resolve the Workers AI binding for the current request/runtime.
 * Returns null when the binding is unavailable (Node local, missing config).
 */
export async function resolveWorkersAiBinding(): Promise<WorkersAiBinding | null> {
  if (testOverride !== undefined) {
    return testOverride;
  }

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
