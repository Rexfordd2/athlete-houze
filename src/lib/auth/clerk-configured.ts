/** True when the Clerk publishable key is available (e.g. preview build). */
export function isClerkPublishableKeyConfigured(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return Boolean(env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim());
}
