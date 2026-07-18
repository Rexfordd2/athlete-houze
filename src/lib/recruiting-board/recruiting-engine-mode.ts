/**
 * Pure recruiting-engine mode guards (no server-only).
 * Safe to import from CLI QA scripts and unit tests.
 */

import { resolveAppEnvironment } from "@/lib/deployment/deployment-env";
import { isRecruitingBoardDevSeedEnabled } from "@/lib/dev/mvp-guards";
import type { RecruitingEngineError } from "./recruiting-engine-contract";

export type RecruitingEngineMode = "local" | "external" | "dev_seed";

const VALID_MODES: readonly RecruitingEngineMode[] = [
  "local",
  "external",
  "dev_seed",
];

export function isCloudflareWorkersRuntime(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(
    env.CF_PAGES ||
      env.CLOUDFLARE_PAGES ||
      env.CLOUDFLARE_WORKERS ||
      env.NEXT_RUNTIME === "edge",
  );
}

export function normalizeRecruitingEngineMode(
  raw: string | undefined,
): RecruitingEngineMode | null {
  if (!raw?.trim()) return null;
  const normalized = raw.trim().toLowerCase();
  return VALID_MODES.includes(normalized as RecruitingEngineMode)
    ? (normalized as RecruitingEngineMode)
    : null;
}

export function getRecruitingEngineServiceUrl(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const raw = env.RECRUITING_ENGINE_SERVICE_URL?.trim();
  if (!raw) return null;
  const normalized = raw.replace(/\/+$/, "");
  try {
    const parsed = new URL(normalized);
    if (isUnusableRecruitingEngineHostname(parsed.hostname)) {
      return null;
    }
  } catch {
    return null;
  }
  return normalized;
}

/**
 * Placeholder / non-routable hosts must not be treated as a configured engine.
 * `.invalid` is reserved (RFC 2606) and never resolves.
 */
export function isUnusableRecruitingEngineHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return true;
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
    // Loopback is usable for local Node engines; Workers cannot reach it.
    return false;
  }
  if (host.endsWith(".invalid")) return true;
  if (host === "example.com" || host.endsWith(".example.com")) return true;
  if (host === "example.org" || host.endsWith(".example.org")) return true;
  return false;
}

export function getRecruitingEngineServiceToken(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const raw = env.RECRUITING_ENGINE_SERVICE_TOKEN?.trim();
  return raw || null;
}

export function resolveRecruitingEngineMode(
  env: Record<string, string | undefined> = process.env,
): RecruitingEngineMode {
  const explicit = normalizeRecruitingEngineMode(env.RECRUITING_ENGINE_MODE);
  if (explicit) {
    return explicit;
  }

  if (isCloudflareWorkersRuntime(env)) {
    return "external";
  }

  const appEnv = resolveAppEnvironment();
  if (appEnv === "test") {
    return "dev_seed";
  }

  return "local";
}

/**
 * Runtime readiness gate for a recruiting engine mode.
 * Pass an isolated `env` object from QA to avoid mutating process.env.
 */
export function validateRecruitingEngineModeForRuntime(
  mode: RecruitingEngineMode,
  env: Record<string, string | undefined> = process.env,
  options?: {
    resolveAppEnv?: () => string;
    isDevSeedEnabled?: () => boolean;
  },
): RecruitingEngineError | null {
  const resolveAppEnv = options?.resolveAppEnv ?? resolveAppEnvironment;
  const isDevSeedEnabled =
    options?.isDevSeedEnabled ?? isRecruitingBoardDevSeedEnabled;

  if (mode === "local" && isCloudflareWorkersRuntime(env)) {
    return {
      public_error:
        "Recruiting builds are not available in this environment. Please try again later or contact support.",
      internal_error_code: "RECRUITING_ENGINE_LOCAL_BLOCKED_ON_WORKERS",
      retryable: false,
    };
  }

  if (mode === "local" && resolveAppEnv() === "production") {
    return {
      public_error:
        "Recruiting builds are not available in this environment. Please try again later or contact support.",
      internal_error_code: "RECRUITING_ENGINE_LOCAL_BLOCKED_IN_PRODUCTION",
      retryable: false,
    };
  }

  // QA isolation: honor APP_ENV=production on the provided env bag even when
  // the process-wide resolver still says local/test.
  if (
    mode === "local" &&
    env.APP_ENV === "production" &&
    resolveAppEnv() !== "production"
  ) {
    return {
      public_error:
        "Recruiting builds are not available in this environment. Please try again later or contact support.",
      internal_error_code: "RECRUITING_ENGINE_LOCAL_BLOCKED_IN_PRODUCTION",
      retryable: false,
    };
  }

  if (mode === "external") {
    if (!getRecruitingEngineServiceUrl(env)) {
      return {
        public_error:
          "Recruiting builds are not configured yet. Please try again later.",
        internal_error_code: "RECRUITING_ENGINE_EXTERNAL_URL_MISSING",
        retryable: false,
      };
    }
    if (!getRecruitingEngineServiceToken(env)) {
      return {
        public_error:
          "Recruiting builds are not configured yet. Please try again later.",
        internal_error_code: "RECRUITING_ENGINE_EXTERNAL_TOKEN_MISSING",
        retryable: false,
      };
    }
    // Workers cannot reach loopback engines — treat as unconfigured.
    if (isCloudflareWorkersRuntime(env)) {
      try {
        const url = getRecruitingEngineServiceUrl(env);
        if (url) {
          const host = new URL(url).hostname.toLowerCase();
          if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
            return {
              public_error:
                "Recruiting builds are not configured yet. Please try again later.",
              internal_error_code: "RECRUITING_ENGINE_EXTERNAL_URL_MISSING",
              retryable: false,
            };
          }
        }
      } catch {
        return {
          public_error:
            "Recruiting builds are not configured yet. Please try again later.",
          internal_error_code: "RECRUITING_ENGINE_EXTERNAL_URL_MISSING",
          retryable: false,
        };
      }
    }
  }

  if (mode === "dev_seed") {
    if (!isDevSeedEnabled()) {
      return {
        public_error:
          "Recruiting demo builds are disabled in this environment.",
        internal_error_code: "RECRUITING_ENGINE_DEV_SEED_BLOCKED",
        retryable: false,
      };
    }
  }

  return null;
}

export function sourceTypeForEngineMode(
  mode: RecruitingEngineMode,
): "dev_seed" | "local_engine" | "external_engine" {
  switch (mode) {
    case "dev_seed":
      return "dev_seed";
    case "external":
      return "external_engine";
    case "local":
      return "local_engine";
  }
}

/** True when public engine errors look athlete-safe (no stacks/paths/tokens). */
export function isSafeRecruitingEnginePublicError(publicError: string): boolean {
  if (!publicError.trim()) return false;
  return !/stack|traceback|token|python|run\.py|subprocess|ENOENT|\\\\|\/Users\/|\/home\/|football-contact-engine/i.test(
    publicError,
  );
}
