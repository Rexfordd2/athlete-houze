import {
  getDeploymentRuntimeConfig,
  isDbConfigured,
  isDemoModePublic,
  isDemoMutationsEnabledForDeployment,
  isDemoResetEnabledForDeployment,
  isOpenAiConfigured,
  isSafePublicHealthEnabled,
  isPreviewLikeAppEnv,
  resolveAppEnvironment,
} from "./deployment-env";
import { assertNoSecretLeak } from "./redact-runtime-config";
import type { DeploymentReadiness } from "./types";

function isDeployLikeRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.NETLIFY ||
      process.env.CF_PAGES ||
      process.env.CI,
  );
}

function parseNodeMajor(version: string | undefined): number | null {
  if (!version) return null;
  const major = Number.parseInt(version.split(".")[0] ?? "", 10);
  return Number.isFinite(major) ? major : null;
}

export function getDeploymentReadiness(): DeploymentReadiness {
  const config = getDeploymentRuntimeConfig();
  const appEnv = resolveAppEnvironment();
  const warnings: string[] = [];
  const blockers: string[] = [];
  const nextActions: string[] = [];

  const siteUrlConfigured =
    config.siteUrlConfigured || config.vercelUrlConfigured;
  const externalQaConfigured = config.siteUrlConfigured;
  const safeDemoMode =
    appEnv === "demo_readonly" &&
    !isDemoMutationsEnabledForDeployment() &&
    !isDemoResetEnabledForDeployment();

  if (!config.dbConfigured) {
    blockers.push("DATABASE_URL is not configured");
    nextActions.push("Set DATABASE_URL in the deployment environment");
  }

  if (appEnv === "demo_writable" && !isDemoMutationsEnabledForDeployment()) {
    blockers.push("demo_writable requires ENABLE_DEMO_MUTATIONS=true");
    nextActions.push("Set ENABLE_DEMO_MUTATIONS=true for writable demo mode");
  }

  if (
    appEnv === "demo_readonly" &&
    process.env.ENABLE_DEMO_MUTATIONS === "true"
  ) {
    blockers.push("demo_readonly cannot enable demo mutations");
    nextActions.push("Set ENABLE_DEMO_MUTATIONS=false for readonly external demo");
  }

  if (
    (isPreviewLikeAppEnv(appEnv) || appEnv === "demo_readonly") &&
    process.env.ENABLE_DEMO_MUTATIONS === "true"
  ) {
    warnings.push("Readonly demo mode should not enable demo mutations");
    nextActions.push("Unset ENABLE_DEMO_MUTATIONS for readonly demo deployments");
  }

  if (
    isDemoResetEnabledForDeployment() &&
    appEnv !== "local" &&
    appEnv !== "test"
  ) {
    blockers.push("Demo reset is enabled in a deployed environment");
    nextActions.push("Set ENABLE_DEMO_RESET=false for external demo deployments");
  }

  if (!siteUrlConfigured) {
    warnings.push("No public site URL configured (SITE_URL or VERCEL_URL)");
    nextActions.push("Set SITE_URL for share links and deployment checks");
  }

  if (!externalQaConfigured) {
    warnings.push("SITE_URL not set — external demo QA cannot run");
    nextActions.push("Set SITE_URL and run npm run external:qa after deploy");
  }

  if (appEnv === "local" && isDeployLikeRuntime()) {
    warnings.push("APP_ENV is local in a deploy-like runtime (CI/hosting detected)");
    nextActions.push("Set APP_ENV=demo_readonly for external demo deployments");
  }

  if (
    (appEnv === "demo_readonly" || isPreviewLikeAppEnv(appEnv)) &&
    !isDemoModePublic()
  ) {
    warnings.push("NEXT_PUBLIC_DEMO_MODE is false in a readonly demo environment");
    nextActions.push("Set NEXT_PUBLIC_DEMO_MODE=true for external demo UI hints");
  }

  if (appEnv === "production" && config.demoMutationsEnabled) {
    warnings.push("Demo mutations are enabled in production app environment");
  }

  if (appEnv === "production" && !isOpenAiConfigured()) {
    warnings.push("OPENAI_API_KEY is not configured (stubs may be used)");
  }

  const nodeMajor = parseNodeMajor(process.version);
  if (nodeMajor !== null && nodeMajor < 20) {
    warnings.push(`Node ${process.version} is below recommended Node 20+ for Next.js 16`);
    nextActions.push("Upgrade Node.js to 20 LTS or later for deployment");
  }

  const readiness: DeploymentReadiness = {
    environmentMode: appEnv,
    dbConfigured: isDbConfigured(),
    demoMode: config.demoMode,
    demoMutationsEnabled: isDemoMutationsEnabledForDeployment(),
    demoResetEnabled: isDemoResetEnabledForDeployment(),
    siteUrlConfigured,
    externalQaConfigured,
    safeDemoMode,
    safePublicHealthEnabled: isSafePublicHealthEnabled(),
    warnings,
    blockers,
    nextActions,
  };

  assertNoSecretLeak(readiness, "deployment readiness");
  return readiness;
}
