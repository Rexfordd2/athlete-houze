import {
  getDeploymentRuntimeConfig,
  isDbConfigured,
  isDemoMutationsEnabledForDeployment,
  isDemoResetEnabledForDeployment,
  isOpenAiConfigured,
  isSafePublicHealthEnabled,
  resolveAppEnvironment,
} from "./deployment-env";
import { assertNoSecretLeak } from "./redact-runtime-config";
import type { DeploymentReadiness } from "./types";

export function getDeploymentReadiness(): DeploymentReadiness {
  const config = getDeploymentRuntimeConfig();
  const appEnv = resolveAppEnvironment();
  const warnings: string[] = [];
  const blockers: string[] = [];
  const nextActions: string[] = [];

  if (!config.dbConfigured) {
    blockers.push("DATABASE_URL is not configured");
    nextActions.push("Set DATABASE_URL in the deployment environment");
  }

  if (appEnv === "demo_writable" && !isDemoMutationsEnabledForDeployment()) {
    blockers.push("demo_writable requires ENABLE_DEMO_MUTATIONS=true");
    nextActions.push("Set ENABLE_DEMO_MUTATIONS=true for writable demo mode");
  }

  if (
    (appEnv === "preview_readonly" || appEnv === "demo_readonly") &&
    process.env.ENABLE_DEMO_MUTATIONS === "true"
  ) {
    warnings.push("Readonly demo mode should not enable demo mutations");
    nextActions.push("Unset ENABLE_DEMO_MUTATIONS for readonly demo deployments");
  }

  if (isDemoResetEnabledForDeployment() && appEnv !== "local" && appEnv !== "test") {
    warnings.push("Demo reset is enabled in a deployed environment");
    nextActions.push("Disable ENABLE_DEMO_RESET unless intentionally resetting live demo data");
  }

  if (!config.siteUrlConfigured && !config.vercelUrlConfigured) {
    warnings.push("No public site URL configured (SITE_URL or VERCEL_URL)");
    nextActions.push("Set SITE_URL for share links and deployment checks");
  }

  if (appEnv === "production" && config.demoMutationsEnabled) {
    warnings.push("Demo mutations are enabled in production app environment");
  }

  if (appEnv === "production" && !isOpenAiConfigured()) {
    warnings.push("OPENAI_API_KEY is not configured (stubs may be used)");
  }

  const readiness: DeploymentReadiness = {
    environmentMode: appEnv,
    dbConfigured: isDbConfigured(),
    demoMode: config.demoMode,
    demoMutationsEnabled: isDemoMutationsEnabledForDeployment(),
    demoResetEnabled: isDemoResetEnabledForDeployment(),
    siteUrlConfigured: config.siteUrlConfigured || config.vercelUrlConfigured,
    safePublicHealthEnabled: isSafePublicHealthEnabled(),
    warnings,
    blockers,
    nextActions,
  };

  assertNoSecretLeak(readiness, "deployment readiness");
  return readiness;
}
