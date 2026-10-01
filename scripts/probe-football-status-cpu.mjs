#!/usr/bin/env node
/**
 * Redacted remote probe for the football legal-status CPU investigation.
 * Prints only: label, HTTP status, wall ms, body length, CPU-error marker.
 * Never prints identities, tokens, cookies, or response bodies.
 *
 * Scenarios (anonymous transport — the status action reads env only):
 *   node scripts/probe-football-status-cpu.mjs <scenario>
 *     baseline   healthz + football GET (cold/warm)
 *     action     POST server action getLegalOnboardingStatusAction xN
 *     prefetch   RSC prefetch requests to private dashboard routes
 *     mixed      action POST concurrent with prefetch requests
 */
const BASE =
  process.env.PROBE_BASE_URL?.trim() ||
  "https://athlete-houze-football-beta-preview.athlete-houze.workers.dev";

// Build-time public action id for getLegalOnboardingStatusAction (not a secret;
// it ships in client JS).
const STATUS_ACTION_ID = process.env.PROBE_STATUS_ACTION_ID?.trim() || "";

const CPU_ERR = /Error 1102|Worker exceeded|CPU time limit|exceededResources/i;

async function probe(label, path, init = {}) {
  const started = Date.now();
  try {
    const res = await fetch(`${BASE}${path}`, { redirect: "manual", ...init });
    const body = await res.text();
    const ms = Date.now() - started;
    const cpu = CPU_ERR.test(body) ? " CPU-ERR" : "";
    console.log(
      `${label} -> ${res.status} in ${ms}ms len=${body.length}${cpu}`,
    );
    return { status: res.status, ms, cpuErr: Boolean(cpu) };
  } catch (err) {
    const ms = Date.now() - started;
    console.log(`${label} -> EXC ${String(err?.message).slice(0, 90)} in ${ms}ms`);
    return { status: 0, ms, cpuErr: false };
  }
}

function actionInit() {
  if (!STATUS_ACTION_ID) {
    throw new Error("PROBE_STATUS_ACTION_ID required for action scenarios");
  }
  return {
    method: "POST",
    headers: {
      accept: "text/x-component",
      "next-action": STATUS_ACTION_ID,
      "content-type": "text/plain;charset=UTF-8",
    },
    body: "[]",
  };
}

function prefetchInit() {
  return {
    method: "GET",
    headers: {
      rsc: "1",
      "next-router-prefetch": "1",
      "next-router-state-tree": "%5B%22%22%2C%7B%22children%22%3A%5B%22football%22%2C%7B%22children%22%3A%5B%22__PAGE__%22%2C%7B%7D%5D%7D%5D%7D%2Cnull%2Cnull%2Ctrue%5D",
    },
  };
}

const scenario = process.argv[2] || "baseline";

async function main() {
  if (scenario === "baseline") {
    await probe("healthz", "/api/healthz");
    await probe("football-GET-1", "/football");
    await probe("football-GET-2", "/football");
    return;
  }
  if (scenario === "action") {
    const n = Number(process.argv[3] || 5);
    let cpuErrs = 0;
    for (let i = 1; i <= n; i++) {
      const r = await probe(
        `status-route-${i}`,
        "/api/football/legal-status",
        { method: "GET", headers: { Accept: "application/json" } },
      );
      if (r.cpuErr || r.status >= 500) cpuErrs++;
    }
    console.log(`summary: ${cpuErrs} cpu/5xx failures of ${n}`);
    return;
  }
  if (scenario === "legacy-action") {
    const n = Number(process.argv[3] || 5);
    let cpuErrs = 0;
    for (let i = 1; i <= n; i++) {
      const r = await probe(`status-action-${i}`, "/football", actionInit());
      if (r.cpuErr || r.status >= 500) cpuErrs++;
    }
    console.log(`summary: ${cpuErrs} cpu/5xx failures of ${n}`);
    return;
  }
  if (scenario === "prefetch") {
    for (const route of ["/dashboard", "/dashboard/passport"]) {
      await probe(`prefetch${route}`, route, prefetchInit());
    }
    return;
  }
  if (scenario === "mixed") {
    const jobs = [
      probe("mixed-status-route", "/api/football/legal-status", {
        method: "GET",
        headers: { Accept: "application/json" },
      }),
      probe("mixed-prefetch-dashboard", "/dashboard", prefetchInit()),
      probe("mixed-prefetch-passport", "/dashboard/passport", prefetchInit()),
      probe("mixed-football-GET", "/football"),
    ];
    await Promise.all(jobs);
    return;
  }
  console.error(`unknown scenario: ${scenario}`);
  process.exit(2);
}

main();
