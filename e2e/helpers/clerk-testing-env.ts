/**
 * Single loading convention for Clerk testing credentials.
 *
 * Canonical file: `e2e/.env.clerk.testing.local` (gitignored).
 * Legacy alias: repo-root `.env.clerk.testing.local`, read only when the
 * canonical file is absent. Values are never logged.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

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

export function loadClerkTestingEnv(): void {
  if (loaded) return;
  loaded = true;
  const file = existsSync(CLERK_TESTING_ENV_CANONICAL)
    ? CLERK_TESTING_ENV_CANONICAL
    : CLERK_TESTING_ENV_LEGACY;
  if (existsSync(file)) dotenv.config({ path: file, override: false });
}

export function clerkTestingEnvPathForDocs(): string {
  return "e2e/.env.clerk.testing.local";
}
