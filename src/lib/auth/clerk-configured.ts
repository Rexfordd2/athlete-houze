/**
 * True when the Clerk publishable key is available (e.g. preview build).
 *
 * Default path uses direct `process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
 * access so Next.js / OpenNext can inline the value at build time. Passing an
 * `env` object is for tests / guards only — that path is not build-inlined.
 */
export function isClerkPublishableKeyConfigured(
  env?: NodeJS.ProcessEnv,
): boolean {
  if (env) {
    return Boolean(env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim());
  }
  return Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim());
}
