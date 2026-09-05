/**
 * Same-origin plus documented Athlete Houze hosts.
 * Cross-origin credentialed calls must match this list; never `*`.
 */

const STATIC_APPROVED_ORIGINS = [
  "https://athletehouze.com",
  "https://www.athletehouze.com",
  "https://beta.athletehouze.com",
  "https://athlete-houze.athlete-houze.workers.dev",
  "https://athlete-houze-football-beta-preview.athlete-houze.workers.dev",
  "http://127.0.0.1:3000",
  "http://localhost:3000",
  "http://127.0.0.1:3100",
  "http://localhost:3100",
] as const;

function originFromEnvUrl(value: string | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export function approvedAthleteHouzeOrigins(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const fromEnv = [
    originFromEnvUrl(env.SITE_URL),
    originFromEnvUrl(env.NEXT_PUBLIC_SITE_URL),
    originFromEnvUrl(env.PREVIEW_SITE_URL),
  ].filter((value): value is string => Boolean(value));
  return [...new Set([...STATIC_APPROVED_ORIGINS, ...fromEnv])];
}

export function isApprovedAthleteHouzeOrigin(
  origin: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const value = origin?.trim();
  if (!value) return false;
  return approvedAthleteHouzeOrigins(env).includes(value);
}
