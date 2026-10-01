import { test } from "@playwright/test";
import {
  gateAuthenticatedAcceptance,
  type AcceptanceCapability,
} from "./authenticated-acceptance";

const REQUIRED_FLAG = "AH_PRODUCTION_COMPLETION";

export function productionCompletionRequired(): boolean {
  const flag = process.env[REQUIRED_FLAG]?.trim().toLowerCase();
  return flag === "required" || flag === "1" || flag === "true";
}

export function productionCompletionBaseUrl(): string {
  return process.env.PLAYWRIGHT_BASE_URL?.trim() || "";
}

export function isFrozenBetaHost(hostname: string): boolean {
  return (
    hostname === "beta.athletehouze.com" ||
    hostname.includes("football-beta-preview") ||
    hostname.endsWith(".workers.dev")
  );
}

export function isProductionApexHost(hostname: string): boolean {
  return hostname === "athletehouze.com" || hostname === "www.athletehouze.com";
}

/**
 * Gate Prompt 2 production completion. Wrong host on a required run is a
 * failure, never a skip — beta stays frozen and must not be targeted.
 */
export function gateProductionCompletion(
  capabilities: readonly AcceptanceCapability[],
): void {
  gateAuthenticatedAcceptance(capabilities);
  const required = productionCompletionRequired();
  const base = productionCompletionBaseUrl();
  let hostname = "";
  try {
    hostname = new URL(base).hostname;
  } catch {
    hostname = "";
  }

  if (required) {
    if (!isProductionApexHost(hostname) || isFrozenBetaHost(hostname)) {
      throw new Error(
        `Production completion was required but PLAYWRIGHT_BASE_URL is not https://athletehouze.com (got ${base || "empty"}). Beta hosts are forbidden while beta is frozen.`,
      );
    }
    return;
  }

  test.skip(
    !required,
    `Not a production-completion gate: skipped because ${REQUIRED_FLAG} is not required. Re-run with ${REQUIRED_FLAG}=required and PLAYWRIGHT_BASE_URL=https://athletehouze.com.`,
  );
}
