/**
 * Single loading convention for Clerk testing credentials.
 *
 * Canonical file: `e2e/.env.clerk.testing.local` (gitignored).
 * Legacy alias: repo-root `.env.clerk.testing.local`, read only when the
 * canonical file is absent. Values are never logged.
 *
 * This loader does not decide whether the target is safe. Playwright config
 * and `gateAuthenticatedAcceptance` call `enforceAuthenticatedE2ePreviewSafety`
 * immediately after it, before any authenticated browser write.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { TEST_SETTINGS_KEYS } from "../../src/lib/deployment/local-preview-settings";

const REPO_ROOT = path.resolve(__dirname, "..", "..");

export const CLERK_TESTING_ENV_CANONICAL = path.join(
  REPO_ROOT,
  "e2e",
  ".env.clerk.testing.local",
);
export const CLERK_TESTING_ENV_LEGACY = path.join(
  REPO_ROOT,
  ".env.clerk.testing.local",
);

let loaded = false;

/**
 * CLERK_TESTING_ENV_FILE names the only file to read. Hosted runs set it so the
 * local file's localhost URL, keyless Clerk key and local DATABASE_URL can never
 * override the hosted target. A named file that does not exist is an error.
 */
function testingEnvFile(): string {
  const explicit = process.env.CLERK_TESTING_ENV_FILE?.trim();
  if (explicit) {
    if (!existsSync(explicit)) {
      throw new Error("CLERK_TESTING_ENV_FILE does not exist; refusing to fall back to the local file.");
    }
    return explicit;
  }
  return existsSync(CLERK_TESTING_ENV_CANONICAL)
    ? CLERK_TESTING_ENV_CANONICAL
    : CLERK_TESTING_ENV_LEGACY;
}

export function loadClerkTestingEnv(): void {
  if (loaded) return;
  loaded = true;
  const file = testingEnvFile();
  if (existsSync(file)) {
    dotenv.config({ path: file, override: false, quiet: true });
    const saved = dotenv.parse(readFileSync(file));
    // Explicitly saved test credentials beat stale exports, like preview builds.
    // Runtime acceptance requirements (e.g. required mode) keep their precedence.
    for (const key of TEST_SETTINGS_KEYS) {
      if (saved[key] !== undefined) process.env[key] = saved[key];
    }
  }
}

export function clerkTestingEnvPathForDocs(): string {
  return "e2e/.env.clerk.testing.local";
}

/** Feature-branch signing only. Absent file keeps the original QA sender secret. */
export const PARTNER_CONSENT_SIGNING_FILE = path.join(
  REPO_ROOT,
  "e2e",
  ".env.partner-consent-signing.local",
);

const PARTNER_CONSENT_SIGNING_KEYS = ["APP_REPORT_HMAC_SECRET", "PARTNER_PAIRING_DISPLAY_KEY"] as const;

/**
 * Overrides only the feature Preview signing keys. The original QA file and
 * Production credentials are not read or written here. Values are never logged.
 */
export function loadPartnerConsentSigningEnv(): void {
  if (!existsSync(PARTNER_CONSENT_SIGNING_FILE)) return;
  const saved = dotenv.parse(readFileSync(PARTNER_CONSENT_SIGNING_FILE));
  for (const key of PARTNER_CONSENT_SIGNING_KEYS) {
    const value = saved[key]?.trim();
    if (value) process.env[key] = value;
  }
}
