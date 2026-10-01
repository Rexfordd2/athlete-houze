/**
 * Launch readiness is stricter than public liveness.
 *
 * `/api/healthz` may stay HTTP 200 with `ok: true` so monitors still see a
 * live Worker. A green homepage or `ok: true` does not prove the athlete
 * workflow works. Production deploy verification must require `launchReady`.
 */

export const LAUNCH_BLOCKER_CODES = [
  "db_not_configured",
  "db_unreachable",
  "legal_not_ready",
  "private_onboarding_not_allowed",
  "authenticated_workflow_not_ready",
  "release_sha_missing",
] as const;

export type LaunchBlockerCode = (typeof LAUNCH_BLOCKER_CODES)[number];

export interface LaunchReadinessInput {
  dbConfigured: boolean;
  dbReachable: boolean;
  legalReady: boolean;
  privateOnboardingAllowed: boolean;
  authenticatedWorkflowReady: boolean;
  releaseSha: string | null;
}

export interface LaunchReadiness {
  launchReady: boolean;
  launchBlockers: LaunchBlockerCode[];
}

export function evaluateLaunchReadiness(
  input: LaunchReadinessInput,
): LaunchReadiness {
  const launchBlockers: LaunchBlockerCode[] = [];

  if (!input.dbConfigured) launchBlockers.push("db_not_configured");
  if (!input.dbReachable) launchBlockers.push("db_unreachable");
  if (!input.legalReady) launchBlockers.push("legal_not_ready");
  if (!input.privateOnboardingAllowed) {
    launchBlockers.push("private_onboarding_not_allowed");
  }
  if (!input.authenticatedWorkflowReady) {
    launchBlockers.push("authenticated_workflow_not_ready");
  }
  if (!input.releaseSha || !/^[0-9a-f]{40}$/i.test(input.releaseSha)) {
    launchBlockers.push("release_sha_missing");
  }

  return {
    launchReady: launchBlockers.length === 0,
    launchBlockers,
  };
}
