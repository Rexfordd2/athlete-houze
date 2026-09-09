/**
 * Preview-only environment loader.
 * Loads `.env.preview.local` explicitly so preview Clerk / DB values cannot
 * piggyback on Next.js auto-loading of `.env.production.local`.
 * Never logs values.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import type { PreviewCheckResult } from "./preview-environment";
import { PREVIEW_REPOSITORY_ROOT } from "./local-preview-settings";

export const PREVIEW_ENV_FILENAME = ".env.preview.local";

/** Current Clerk public vars for preview builds — not the deprecated AFTER_* names. */
export const PREVIEW_REQUIRED_CLERK_PUBLIC_VARS = [
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_CLERK_SIGN_IN_URL",
  "NEXT_PUBLIC_CLERK_SIGN_UP_URL",
  "NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL",
  "NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL",
] as const;

export type PreviewClerkPublicVar =
  (typeof PREVIEW_REQUIRED_CLERK_PUBLIC_VARS)[number];

export interface LoadPreviewEnvResult {
  loaded: boolean;
  path: string;
  /** Absolute path attempted */
  absolutePath: string;
}

/**
 * Load repository-root `.env.preview.local` into `process.env`.
 * Defaults to override=true so preview values win over any prior shell/dotenv state.
 */
export function loadPreviewEnv(options?: {
  cwd?: string;
  filename?: string;
  override?: boolean;
}): LoadPreviewEnvResult {
  const cwd = options?.cwd ?? PREVIEW_REPOSITORY_ROOT;
  const filename = options?.filename ?? PREVIEW_ENV_FILENAME;
  const absolutePath = path.resolve(cwd, filename);
  if (!existsSync(absolutePath)) {
    return { loaded: false, path: filename, absolutePath };
  }
  dotenv.config({
    path: absolutePath,
    override: options?.override ?? true,
    quiet: true,
  });
  return { loaded: true, path: filename, absolutePath };
}

/** Presence-only: non-empty after trim. Never inspects or returns values. */
export function isEnvVarPresent(
  env: Record<string, string | undefined>,
  name: string,
): boolean {
  return Boolean(env[name]?.trim());
}

/**
 * Fail-closed checks for the five Clerk public preview variables.
 * Does not require CLERK_SECRET_KEY (runtime-only on the preview Worker).
 */
export function validatePreviewClerkPublicEnv(
  env: Record<string, string | undefined>,
): PreviewCheckResult[] {
  return PREVIEW_REQUIRED_CLERK_PUBLIC_VARS.map((key) => {
    const present = isEnvVarPresent(env, key);
    return {
      key: `clerk_public_${key}`,
      status: present ? "pass" : "fail",
      detail: present ? `${key} is present` : `${key} is missing`,
    };
  });
}

/** True when all five required Clerk public vars are present (presence-only). */
export function previewClerkPublicEnvReady(
  env: Record<string, string | undefined>,
): boolean {
  return validatePreviewClerkPublicEnv(env).every((c) => c.status === "pass");
}

/**
 * Assert CLERK_SECRET_KEY must not be required at build/preflight time.
 * Presence in the loaded preview file is allowed but never mandated here.
 */
export function clerkSecretKeyNotRequiredForPreviewBuild(): PreviewCheckResult {
  return {
    key: "clerk_secret_runtime_only",
    status: "pass",
    detail:
      "CLERK_SECRET_KEY is not required at preview build/preflight; runtime secret on preview Worker only",
  };
}
