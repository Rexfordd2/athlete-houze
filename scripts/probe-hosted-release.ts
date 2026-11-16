#!/usr/bin/env tsx
/**
 * Read-only probe of one hosted origin.
 *
 * Prints a single gate result. Does not deploy, sign in, or write data.
 * A Vercel login page is one blocked result, not a list of product failures.
 */
import https from "node:https";
import { vercelProtectionBypassHeaders } from "@/lib/deployment/vercel-protection-bypass";
import {
  VERCEL_LOGIN_WALL_ERROR,
  vercelLoginWall,
} from "@/lib/deployment/staged-worker-smoke";

function read(url: URL, base: string): Promise<{ status: number; body: string; location: string | null }> {
  const bypass = vercelProtectionBypassHeaders(url.href, {
    VERCEL_AUTOMATION_BYPASS_SECRET: process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
    PLAYWRIGHT_BASE_URL: base,
  });
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      { method: "GET", headers: { "cache-control": "no-cache", ...bypass } },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => {
          const location = response.headers.location;
          resolve({
            status: response.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8"),
            location: Array.isArray(location) ? location[0] ?? null : location ?? null,
          });
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}

async function main() {
  const raw = process.argv[2]?.trim();
  if (!raw?.startsWith("https://")) {
    console.error("Usage: npx tsx scripts/probe-hosted-release.ts https://host");
    process.exit(1);
  }
  const base = raw.replace(/\/$/, "");
  const response = await read(new URL("/api/healthz", `${base}/`), base);
  if (vercelLoginWall(response.body, response.location)) {
    console.error(VERCEL_LOGIN_WALL_ERROR);
    process.exit(2);
  }
  let health: { ok?: boolean; releaseSha?: string | null; appMode?: string; dbReachable?: boolean };
  try {
    health = JSON.parse(response.body) as typeof health;
  } catch {
    console.error(`/api/healthz status ${response.status} was not JSON`);
    process.exit(1);
  }
  console.log(
    JSON.stringify({
      status: response.status,
      ok: health.ok === true,
      releaseSha: health.releaseSha ?? null,
      appMode: health.appMode ?? null,
      dbReachable: health.dbReachable === true,
    }),
  );
  process.exit(health.ok === true ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "probe failed");
  process.exit(1);
});
