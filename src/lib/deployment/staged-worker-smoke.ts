export type FetchedRoute = {
  path: string;
  status: number;
  location: string | null;
  body: string;
};

export type HealthSmoke = {
  ok?: boolean;
  releaseSha?: string | null;
  dbReachable?: boolean;
  authenticatedWorkflowReady?: boolean;
  launchReady?: boolean;
  launchBlockers?: unknown;
  legalConfiguration?: {
    ready?: boolean;
    privateOnboardingAllowed?: boolean;
  };
};

export function workerException(body: string): string | null {
  if (body.includes("error code: 1101")) return "error code: 1101";
  if (body.includes("Unexpected loadManifest")) return "Unexpected loadManifest";
  return null;
}

/**
 * Vercel Deployment Protection answers with its own login page, including on
 * `/api/healthz`. That page is not the Worker and must not be scored as a
 * missing release SHA or a down database.
 */
export function vercelLoginWall(body: string, location?: string | null): boolean {
  const text = body.toLowerCase();
  if (text.includes("log in to vercel") && text.includes("vercel.com/login")) return true;
  if (text.includes("protected by vercel authentication")) return true;
  if (!location) return false;
  try {
    const url = new URL(location);
    return (
      url.hostname === "vercel.com" &&
      (url.pathname === "/login" || url.pathname.startsWith("/sso-api"))
    );
  } catch {
    return false;
  }
}

export const VERCEL_LOGIN_WALL_ERROR =
  "/api/healthz is behind Vercel Deployment Protection, so this is not a health result.";

export function assertLaunchRoutes(input: {
  expectedSha: string;
  health: HealthSmoke;
  healthRoute: FetchedRoute;
  signIn: FetchedRoute;
  scan: FetchedRoute;
  sprint: FetchedRoute;
  dashboard: FetchedRoute;
}): string[] {
  if (vercelLoginWall(input.healthRoute.body, input.healthRoute.location)) {
    return [VERCEL_LOGIN_WALL_ERROR];
  }

  const errors: string[] = [];
  const routes = [
    input.healthRoute,
    input.signIn,
    input.scan,
    input.sprint,
    input.dashboard,
  ];
  for (const route of routes) {
    const exception = workerException(route.body);
    if (exception) {
      errors.push(`${route.path} raised ${exception}`);
    }
  }

  if (input.healthRoute.status !== 200) {
    errors.push(`/api/healthz status ${input.healthRoute.status}`);
  }
  if (input.health.releaseSha !== input.expectedSha) {
    errors.push(
      `releaseSha expected ${input.expectedSha}, received ${input.health.releaseSha ?? "none"}`,
    );
  }
  if (input.health.ok !== true) errors.push("health.ok was not true");
  if (input.health.dbReachable !== true) errors.push("health.dbReachable was not true");
  if (input.health.authenticatedWorkflowReady !== true) {
    errors.push("authenticatedWorkflowReady was not true");
  }
  if (input.health.launchReady !== true) {
    const blockers = Array.isArray(input.health.launchBlockers)
      ? input.health.launchBlockers.join(", ")
      : "unknown";
    errors.push(`health.launchReady failed: ${blockers}`);
  }
  if (input.health.legalConfiguration?.ready !== true) {
    errors.push("legal configuration is not ready");
  }
  if (input.health.legalConfiguration?.privateOnboardingAllowed !== true) {
    errors.push("private onboarding is not allowed");
  }

  if (input.signIn.status !== 200) {
    errors.push(`/sign-in status ${input.signIn.status}`);
  }

  if (input.scan.status !== 200) {
    errors.push(`/opportunity-scan status ${input.scan.status}`);
  } else if (!input.scan.body.includes("Athlete Opportunity Scan")) {
    errors.push("Opportunity Scan did not render its launch contract");
  }
  if (/https:\/\/(?:buy|checkout)\.stripe\.com/i.test(input.scan.body)) {
    errors.push("Opportunity Scan rendered a Stripe checkout URL");
  }

  if (input.sprint.status !== 200) {
    errors.push(`/proof-sprint status ${input.sprint.status}`);
  } else if (!input.sprint.body.includes("Founding Athlete Proof Sprint")) {
    errors.push("Proof Sprint did not render its launch contract");
  }
  if (!input.sprint.body.includes('data-proof-sprint-checkout="manual"')) {
    errors.push("Proof Sprint is not in manual reservation mode");
  }
  if (/https:\/\/(?:buy|checkout)\.stripe\.com/i.test(input.sprint.body)) {
    errors.push("A Stripe checkout URL was rendered in the no-Stripe release");
  }

  const dashboardStatus = input.dashboard.status;
  const denied =
    dashboardStatus === 307 || dashboardStatus === 302 || dashboardStatus === 303;
  if (!denied) {
    errors.push(`/dashboard status ${dashboardStatus} did not deny anonymous access`);
  }
  if (!input.dashboard.location?.includes("/sign-in")) {
    errors.push("anonymous /dashboard did not redirect to /sign-in");
  }

  return errors;
}
