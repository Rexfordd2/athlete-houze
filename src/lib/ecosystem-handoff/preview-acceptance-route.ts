/**
 * Preview-only browser acceptance route for the real handoff card.
 *
 * The path is not under a leading underscore. This Next.js version treats a
 * folder whose name starts with `_` as a private folder, so it would never
 * become a URL.
 */
export const ECOSYSTEM_HANDOFF_ACCEPTANCE_PATH =
  "/dashboard/acceptance/ecosystem-handoff";

export function isEcosystemHandoffAcceptancePath(pathname: string): boolean {
  return (
    pathname === ECOSYSTEM_HANDOFF_ACCEPTANCE_PATH ||
    pathname.startsWith(`${ECOSYSTEM_HANDOFF_ACCEPTANCE_PATH}/`)
  );
}

/** True only for the isolated preview deployment. Production stays closed. */
export function previewAcceptanceSurfaceEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.APP_ENV?.trim() === "preview";
}
