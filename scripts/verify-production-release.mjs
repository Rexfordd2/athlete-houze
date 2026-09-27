import { pathToFileURL } from "node:url";

/**
 * Production smoke after Wrangler reports the Worker uploaded.
 *
 * An HTTP 200 from /api/healthz is not enough: Cloudflare can still be
 * serving the previous release while routes propagate. Keep reading until
 * the body releaseSha matches the GitHub SHA that was just deployed.
 */
const DEFAULT_ATTEMPTS = 24;
const DEFAULT_PAUSE_MS = 5_000;

/**
 * @typedef {{
 *   ok: boolean,
 *   status: number,
 *   statusText?: string,
 *   text: () => Promise<string>,
 * }} ReleaseProbeResponse
 */

/**
 * @param {{
 *   base: string,
 *   expectedSha?: string,
 *   fetchImpl?: (url: string, init?: { headers?: Record<string, string>, redirect?: string }) => Promise<ReleaseProbeResponse>,
 *   pause?: (ms: number) => Promise<void>,
 *   attempts?: number,
 *   pauseMs?: number,
 *   now?: () => number,
 *   log?: (line: string) => void,
 * }} options
 */
export async function waitForReleasedHealth({
  base,
  expectedSha,
  fetchImpl = fetch,
  pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  attempts = DEFAULT_ATTEMPTS,
  pauseMs = DEFAULT_PAUSE_MS,
  now = () => Date.now(),
  log = console.log,
}) {
  if (!expectedSha) {
    throw new Error("EXPECTED_RELEASE_SHA is missing");
  }

  let lastStatus = "no response";
  let lastSha = null;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const url = `${base}/api/healthz?release_check=${now()}`;
    try {
      const response = await fetchImpl(url, {
        headers: { "cache-control": "no-cache" },
        redirect: "follow",
      });
      lastStatus = `${response.status}${response.statusText ? ` ${response.statusText}` : ""}`.trim();
      const body = await response.text();
      if (response.ok) {
        let health = null;
        try {
          health = JSON.parse(body);
        } catch {
          health = null;
        }
        lastSha = health?.releaseSha ?? null;
        if (health?.releaseSha === expectedSha) return health;
      } else {
        lastSha = null;
      }
    } catch (error) {
      lastStatus = error instanceof Error ? error.message : String(error);
      lastSha = null;
    }

    log(`observed releaseSha=${lastSha ?? "none"} status=${lastStatus}`);
    if (attempt < attempts) await pause(pauseMs);
  }

  throw new Error(
    `Health check did not converge: expected ${expectedSha}, last observed ${lastSha ?? "none"}, last HTTP ${lastStatus}`,
  );
}

async function readReady(base, path, fetchImpl, pause) {
  let last = "no response";
  for (let attempt = 1; attempt <= 12; attempt += 1) {
    try {
      const response = await fetchImpl(`${base}${path}`, {
        headers: { "cache-control": "no-cache" },
        redirect: "follow",
      });
      const body = await response.text();
      if (response.ok) return body;
      last = `${response.status} ${response.statusText}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await pause(DEFAULT_PAUSE_MS);
  }
  throw new Error(`${path} did not become ready: ${last}`);
}

export async function verifyProductionRelease({
  base = "https://athletehouze.com",
  expectedSha = process.env.EXPECTED_RELEASE_SHA,
  fetchImpl = fetch,
  pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  log = console.log,
} = {}) {
  const health = await waitForReleasedHealth({
    base,
    expectedSha,
    fetchImpl,
    pause,
    log,
  });

  if (health.ok !== true) {
    throw new Error("Public liveness ok flag was not true");
  }
  if (health.dbReachable !== true) {
    throw new Error("Production database was not reachable");
  }
  if (health.legalConfiguration?.ready !== true) {
    throw new Error("Legal configuration is not ready for private onboarding");
  }
  if (health.legalConfiguration?.privateOnboardingAllowed !== true) {
    throw new Error("Private onboarding is not allowed");
  }
  if (health.authenticatedWorkflowReady !== true) {
    throw new Error("Authenticated athlete workflow is not marked ready");
  }
  if (health.launchReady !== true) {
    const blockers = Array.isArray(health.launchBlockers)
      ? health.launchBlockers.join(", ")
      : "unknown";
    throw new Error(`Launch readiness failed: ${blockers}`);
  }

  const [scan, sprint] = await Promise.all([
    readReady(base, "/opportunity-scan", fetchImpl, pause),
    readReady(base, "/proof-sprint", fetchImpl, pause),
  ]);
  if (!scan.includes("Athlete Opportunity Scan")) {
    throw new Error("Opportunity Scan route did not render its launch contract");
  }
  if (!sprint.includes("Founding Athlete Proof Sprint")) {
    throw new Error("Proof Sprint route did not render its launch contract");
  }
  if (!sprint.includes('data-proof-sprint-checkout="manual"')) {
    throw new Error("Proof Sprint is not in manual reservation mode");
  }
  if (/https:\/\/(?:buy|checkout)\.stripe\.com/i.test(sprint)) {
    throw new Error("A Stripe checkout URL was rendered in the no-Stripe release");
  }

  log(`Verified production release ${expectedSha}`);
  log("Verified /opportunity-scan (200)");
  log("Verified /proof-sprint (200, manual reservation mode)");
}

const invokedDirectly = Boolean(
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href,
);

if (invokedDirectly) {
  verifyProductionRelease().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
