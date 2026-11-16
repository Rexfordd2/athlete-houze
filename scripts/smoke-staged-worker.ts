#!/usr/bin/env tsx
/**
 * Read-only smoke of an uploaded Worker version. A failure leaves
 * versionSmokePassed false, which blocks promotion.
 */
import { readFileSync, writeFileSync } from "node:fs";
import https from "node:https";
import path from "node:path";
import { OPEN_NEXT_DIR } from "@/lib/deployment/artifact-guard";
import { vercelProtectionBypassHeaders } from "@/lib/deployment/vercel-protection-bypass";
import {
  assertLaunchRoutes,
  type FetchedRoute,
  type HealthSmoke,
} from "@/lib/deployment/staged-worker-smoke";

const VERSION_FILE = path.join(process.cwd(), OPEN_NEXT_DIR, "worker-version.json");

type VersionRecord = {
  versionId: string;
  versionUrl: string;
  releaseSha: string | null;
  versionSmokePassed: boolean;
};

function requestOnce(target: URL, base: string): Promise<FetchedRoute> {
  const bypass = vercelProtectionBypassHeaders(target.href, {
    VERCEL_AUTOMATION_BYPASS_SECRET: process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
    PLAYWRIGHT_BASE_URL: base,
  });
  return new Promise((resolve) => {
    const req = https.request(
      target,
      {
        method: "GET",
        headers: { "cache-control": "no-cache", ...bypass },
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => {
          const location = response.headers.location;
          resolve({
            path: target.pathname,
            status: response.statusCode ?? 0,
            location: Array.isArray(location) ? location[0] ?? null : location ?? null,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", (error) => {
      resolve({ path: target.pathname, status: 599, location: null, body: error.message });
    });
    req.end();
  });
}

async function readRoute(base: string, routePath: string, follow: boolean): Promise<FetchedRoute> {
  let target = new URL(routePath, base);
  let response = await requestOnce(target, base);
  for (let hop = 0; hop < 5 && follow; hop += 1) {
    if (response.status < 300 || response.status >= 400 || !response.location) break;
    target = new URL(response.location, target);
    response = await requestOnce(target, base);
  }
  return { ...response, path: routePath };
}

async function main() {
  const record = JSON.parse(readFileSync(VERSION_FILE, "utf8")) as VersionRecord;
  const base = (process.env.SMOKE_BASE_URL?.trim() || record.versionUrl).replace(/\/$/, "");
  const expectedSha = process.env.EXPECTED_RELEASE_SHA?.trim() || record.releaseSha || "";
  if (!base.startsWith("https://") || !expectedSha) {
    throw new Error("Version smoke needs an https base URL and an expected release SHA.");
  }
  const staged = !process.env.SMOKE_BASE_URL?.trim();
  console.log(`Smoking ${base} for ${expectedSha}`);

  const attempts = Number(process.env.SMOKE_ATTEMPTS ?? "12");
  const pauseMs = Number(process.env.SMOKE_PAUSE_MS ?? "5000");
  let errors: string[] = ["no response"];
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const [healthRoute, signIn, scan, sprint, dashboard] = await Promise.all([
      readRoute(base, "/api/healthz", true),
      readRoute(base, "/sign-in", true),
      readRoute(base, "/opportunity-scan", true),
      readRoute(base, "/proof-sprint", true),
      readRoute(base, "/dashboard", false),
    ]);
    let health: HealthSmoke = {};
    try {
      health = JSON.parse(healthRoute.body) as HealthSmoke;
    } catch {
      health = {};
    }
    errors = assertLaunchRoutes({
      expectedSha,
      health,
      healthRoute,
      signIn,
      scan,
      sprint,
      dashboard,
    });
    if (errors.length === 0) break;
    console.error(`Attempt ${attempt} failed: ${errors.join("; ")}`);
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, pauseMs));
  }
  if (errors.length > 0) {
    if (staged) record.versionSmokePassed = false;
    writeFileSync(VERSION_FILE, JSON.stringify(record, null, 2));
    for (const error of errors) console.error(`✗ ${error}`);
    console.error(
      staged
        ? "Version smoke failed. Production traffic was not changed."
        : "Production smoke failed.",
    );
    process.exit(1);
  }

  record.versionSmokePassed = true;
  writeFileSync(VERSION_FILE, JSON.stringify(record, null, 2));
  console.log(`Verified Worker version ${record.versionId} at ${base}`);
  console.log("Verified /api/healthz, /sign-in, /opportunity-scan, /proof-sprint");
  console.log("Verified anonymous /dashboard redirects to /sign-in");
  console.log(
    staged
      ? "No error 1101. Production traffic was not changed."
      : "No error 1101. Production smoke passed.",
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
