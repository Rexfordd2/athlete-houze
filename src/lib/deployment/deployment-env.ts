import type { AppEnvironment, SafeRuntimeConfig } from "./types";

const VALID_APP_ENVS: readonly AppEnvironment[] = [
  "local",
  "test",
  "preview",
  "preview_readonly",
  "demo_readonly",
  "demo_writable",
  "production",
];

/** Football-beta remote preview and local preview_readonly share safe defaults. */
export function isPreviewLikeAppEnv(appEnv: AppEnvironment): boolean {
  return appEnv === "preview" || appEnv === "preview_readonly";
}

function normalizeAppEnv(raw: string | undefined): AppEnvironment {
  if (raw && VALID_APP_ENVS.includes(raw as AppEnvironment)) {
    return raw as AppEnvironment;
  }
  if (process.env.NODE_ENV === "test") {
    return "test";
  }
  if (process.env.NODE_ENV === "production") {
    return "production";
  }
  return "local";
}

function isTruthyEnv(value: string | undefined): boolean {
  return value === "true" || value === "1";
}

function safeHostLabel(url: string | undefined): string | null {
  if (!url?.trim()) return null;
  try {
    const parsed = new URL(url.startsWith("http") ? url : `https://${url}`);
    return parsed.host;
  } catch {
    return "[invalid-url]";
  }
}

export function resolveAppEnvironment(): AppEnvironment {
  return normalizeAppEnv(process.env.APP_ENV);
}

export function isDemoModePublic(): boolean {
  return isTruthyEnv(process.env.NEXT_PUBLIC_DEMO_MODE);
}

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function isOpenAiConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export function isDemoMutationsEnabledForDeployment(): boolean {
  const appEnv = resolveAppEnvironment();
  if (appEnv === "local" || appEnv === "test") {
    return true;
  }
  if (
    isPreviewLikeAppEnv(appEnv) ||
    appEnv === "demo_readonly"
  ) {
    return false;
  }
  if (appEnv === "demo_writable") {
    return isTruthyEnv(process.env.ENABLE_DEMO_MUTATIONS);
  }
  if (appEnv === "production") {
    return isTruthyEnv(process.env.ENABLE_DEMO_MUTATIONS);
  }
  return isTruthyEnv(process.env.ENABLE_DEMO_MUTATIONS);
}

export function isDemoResetEnabledForDeployment(): boolean {
  if (!isDemoMutationsEnabledForDeployment()) {
    return false;
  }
  return isTruthyEnv(process.env.ENABLE_DEMO_RESET);
}

export function isSafePublicHealthEnabled(): boolean {
  const appEnv = resolveAppEnvironment();
  return appEnv !== "production" || isTruthyEnv(process.env.ENABLE_DEV_HEALTH);
}

export function getDeploymentRuntimeConfig(): SafeRuntimeConfig {
  const appEnv = resolveAppEnvironment();
  const siteUrl = process.env.SITE_URL?.trim();
  const vercelUrl = process.env.VERCEL_URL?.trim();

  return {
    appEnv,
    nodeEnv: process.env.NODE_ENV ?? "development",
    demoMode:
      isDemoModePublic() ||
      appEnv.startsWith("demo_") ||
      isPreviewLikeAppEnv(appEnv),
    demoMutationsEnabled: isDemoMutationsEnabledForDeployment(),
    demoResetEnabled: isDemoResetEnabledForDeployment(),
    dbConfigured: isDbConfigured(),
    openaiConfigured: isOpenAiConfigured(),
    siteUrlConfigured: Boolean(siteUrl),
    siteUrlLabel: safeHostLabel(siteUrl),
    vercelUrlConfigured: Boolean(vercelUrl),
    vercelUrlLabel: safeHostLabel(vercelUrl),
  };
}
