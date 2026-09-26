/**
 * Fail-closed target check for authenticated preview E2E.
 *
 * The retained-tool suite signs in and writes. A testing file that still holds
 * a production database URL or live Clerk keys must stop the run before
 * Playwright launches a browser. There is no override flag.
 *
 * Host classification reuses `isClassifiedProductionDatabase` and
 * `classifyMigrationTarget`. Connection strings and key material are never
 * interpolated into errors.
 */
import {
  PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  databaseHostFingerprint,
  isClassifiedProductionDatabase,
  previewDatabaseAssertionAccepted,
} from "./preview-environment";
import { classifyMigrationTarget, neonEndpointId } from "./migration-target";

const REFUSAL = "Authenticated E2E refused:";

function refusal(detail: string): string {
  return `${REFUSAL} ${detail}`;
}

/**
 * True when this URL is the committed production database, including the
 * direct Neon host for the same endpoint.
 *
 * An operator fingerprint is consulted only when it names that same production
 * endpoint (pooler or direct). A fingerprint pointed at the preview host must
 * not hide the committed production host, and must not reclassify the preview
 * host as production.
 */
export function authenticatedE2eDatabaseIsProduction(
  databaseUrl: string,
  productionHostFingerprint?: string,
): boolean {
  if (matchesKnownProductionHost(databaseUrl, PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT)) {
    return true;
  }
  const extra = productionHostFingerprint?.trim();
  if (!extra || !fingerprintIdentifiesCommittedProduction(extra)) return false;
  return matchesKnownProductionHost(databaseUrl, extra);
}

function matchesKnownProductionHost(databaseUrl: string, fingerprint: string): boolean {
  if (isClassifiedProductionDatabase(databaseUrl, fingerprint)) return true;
  return classifyMigrationTarget(databaseUrl, fingerprint)?.classification === "production";
}

function fingerprintIdentifiesCommittedProduction(fingerprint: string): boolean {
  if (fingerprint.trim().toLowerCase() === PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT) {
    return true;
  }
  const extraEndpoint = neonEndpointId(fingerprint);
  const committedEndpoint = neonEndpointId(PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT);
  return Boolean(extraEndpoint && committedEndpoint && extraEndpoint === committedEndpoint);
}

/** Names every unsafe condition. Values are never included. */
export function authenticatedE2eSafetyFailures(
  env: Record<string, string | undefined>,
): string[] {
  const failures: string[] = [];
  const assertion = env.PREVIEW_DATABASE_ASSERTION;

  if (!assertion?.trim()) {
    failures.push(refusal("PREVIEW_DATABASE_ASSERTION is missing."));
  } else if (!previewDatabaseAssertionAccepted(assertion)) {
    failures.push(refusal("PREVIEW_DATABASE_ASSERTION is not confirmed_non_production."));
  }

  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    failures.push(refusal("DATABASE_URL is missing."));
  } else if (!databaseHostFingerprint(databaseUrl)) {
    failures.push(refusal("DATABASE_URL could not be classified."));
  } else if (
    authenticatedE2eDatabaseIsProduction(
      databaseUrl,
      env.PRODUCTION_DATABASE_HOST_FINGERPRINT,
    )
  ) {
    failures.push(refusal("DATABASE_URL is classified as production."));
  }

  if (!env.CLERK_SECRET_KEY?.trim().startsWith("sk_test_")) {
    failures.push(refusal("CLERK_SECRET_KEY is not a test key."));
  }
  if (!env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim().startsWith("pk_test_")) {
    failures.push(refusal("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is not a test key."));
  }
  const alternatePublishable = env.CLERK_PUBLISHABLE_KEY?.trim();
  if (alternatePublishable && !alternatePublishable.startsWith("pk_test_")) {
    failures.push(refusal("CLERK_PUBLISHABLE_KEY is not a test key."));
  }

  return failures;
}

function authenticatedCredentialsPresent(
  env: Record<string, string | undefined>,
): boolean {
  return Boolean(
    env.CLERK_SECRET_KEY?.trim() ||
      env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() ||
      env.CLERK_PUBLISHABLE_KEY?.trim(),
  );
}

function acceptanceRunIsRequired(env: Record<string, string | undefined>): boolean {
  const flag = env.AH_AUTHENTICATED_ACCEPTANCE?.trim().toLowerCase();
  return flag === "required" || flag === "1" || flag === "true";
}

/**
 * Throw before authenticated browser work when the loaded target is unsafe.
 *
 * Absent Clerk keys on an ordinary run stay quiet so unauthenticated CI can
 * skip. A required run, or any run that actually has Clerk keys, must pass
 * every preview condition. `ALLOW_PRODUCTION_E2E` is not read.
 */
export function enforceAuthenticatedE2ePreviewSafety(
  env: Record<string, string | undefined>,
): void {
  if (!authenticatedCredentialsPresent(env) && !acceptanceRunIsRequired(env)) return;
  const failures = authenticatedE2eSafetyFailures(env);
  if (failures.length === 0) return;
  throw new Error(failures.join("\n"));
}
