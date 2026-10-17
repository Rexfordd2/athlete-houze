import { spawnSync } from "node:child_process";

/** Full lowercase Git object id. */
export const FULL_GIT_SHA_RE = /^[0-9a-f]{40}$/;

/**
 * Normalize a candidate release SHA.
 * Returns null when missing/malformed — never fabricates a value.
 */
export function normalizeReleaseSha(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  if (!FULL_GIT_SHA_RE.test(trimmed)) return null;
  return trimmed;
}

/** Vercel-injected Git metadata on build and serverless runtime (not fabricated locally). */
const VERCEL_GIT_SHA_ENV = "VERCEL_GIT_COMMIT_SHA";

/**
 * Resolve release SHA from process env (build-time or runtime injection).
 *
 * OpenNext site builds bake `BAKED_RELEASE_SHA` and may set `RELEASE_SHA`.
 * Vercel Preview/Production `next build` deployments rely on
 * {@link VERCEL_GIT_SHA_ENV} when no explicit release env is set.
 */
export function resolveReleaseShaFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  return normalizeReleaseSha(
    env.RELEASE_SHA ?? env.NEXT_PUBLIC_RELEASE_SHA ?? env[VERCEL_GIT_SHA_ENV],
  );
}

/**
 * Read the Git HEAD object id for the current working tree.
 * Returns null when Git metadata is unavailable or malformed.
 */
export function resolveGitHeadSha(cwd: string = process.cwd()): string | null {
  try {
    const result = spawnSync("git", ["rev-parse", "HEAD"], {
      cwd,
      encoding: "utf8",
      windowsHide: true,
    });
    if (result.status !== 0) return null;
    return normalizeReleaseSha(result.stdout);
  } catch {
    return null;
  }
}

/**
 * Prefer an explicitly baked/env SHA. Falls back to live Git HEAD only when
 * callers opt in (build scripts). Runtime health reads baked/env only.
 */
export function resolveReleaseSha(options?: {
  env?: NodeJS.ProcessEnv;
  baked?: string | null;
  allowGitHead?: boolean;
  cwd?: string;
}): string | null {
  const fromEnv = resolveReleaseShaFromEnv(options?.env);
  if (fromEnv) return fromEnv;

  const fromBaked = normalizeReleaseSha(options?.baked);
  if (fromBaked) return fromBaked;

  if (options?.allowGitHead) {
    return resolveGitHeadSha(options.cwd);
  }

  return null;
}
