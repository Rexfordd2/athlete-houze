#!/usr/bin/env tsx
/**
 * Post-deploy remote smoke for football-beta preview.
 * Requires SITE_URL pointing at the preview Worker (not production apex).
 * Never prints secret values.
 *
 * A 200 from /api/healthz is not enough: the payload must identify preview
 * mode, a reachable isolated database, and the exact SHA this checkout built.
 */
import { loadPreviewEnv } from "@/lib/deployment/load-preview-env";
import { redactStringForLogs } from "@/lib/deployment";

loadPreviewEnv({ override: true });
import {
  PREVIEW_WORKER_NAME,
  PRODUCTION_HOSTS,
} from "@/lib/deployment/preview-environment";
import { readPreviewHealthIdentity } from "@/lib/deployment/preview-smoke";
import { resolveGitHeadSha } from "@/lib/deployment/release-sha";

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function assertPreviewHealthIdentity(body: string): void {
  const result = readPreviewHealthIdentity(body, resolveGitHeadSha());
  if (!result.ok) fail(result.reason);
  console.log(
    `✓ healthz identity: appMode=${result.identity.appMode} dbReachable releaseSha=${result.identity.releaseSha}`,
  );
}

async function main() {
  const siteUrl = process.env.SITE_URL?.trim();
  if (!siteUrl) {
    fail(
      "SITE_URL is required for smoke:preview. Set it to the preview workers.dev URL after first deploy.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(siteUrl);
  } catch {
    fail("SITE_URL is not a valid URL");
  }

  const host = parsed.hostname.toLowerCase();
  for (const banned of PRODUCTION_HOSTS) {
    if (host === banned || host.endsWith(`.${banned}`)) {
      fail(`SITE_URL host ${host} is a production domain — refuse preview smoke`);
    }
  }

  if (!host.includes("workers.dev") && !host.includes(PREVIEW_WORKER_NAME)) {
    console.warn(
      `! SITE_URL host ${host} does not look like the preview Worker; continuing with explicit operator override.`,
    );
  }

  console.log(`Preview smoke against host: ${host}`);
  console.log(`Worker expected: ${PREVIEW_WORKER_NAME}\n`);

  const paths = [
    "/",
    "/api/healthz",
    "/football",
    "/investors",
    "/experience",
    "/recruiting-board",
    "/dashboard/highlights",
  ];
  let failures = 0;

  for (const path of paths) {
    const url = new URL(path, parsed).toString();
    try {
      // healthz is a JSON identity probe. Including text/html in Accept makes
      // Clerk's preview handshake return 307 (dev-browser-missing) before the
      // route runs. Pages keep the HTML-capable Accept for reachability.
      const res = await fetch(url, {
        redirect: "manual",
        headers: {
          Accept:
            path === "/api/healthz"
              ? "application/json"
              : "text/html,application/json",
        },
      });
      const status = res.status;
      const ok =
        path === "/api/healthz"
          ? status === 200
          : status >= 200 && status < 400;
      const icon = ok ? "✓" : "✗";
      console.log(`${icon} ${path} → ${status}`);
      if (!ok) failures += 1;

      if (path === "/api/healthz" && status === 200) {
        const body = await res.text();
        if (/postgres(?:ql)?:\/\//i.test(body) || /DATABASE_URL/i.test(body)) {
          fail("healthz response appears to leak database credentials");
        }
        assertPreviewHealthIdentity(body);
      }
    } catch (err) {
      failures += 1;
      const message = err instanceof Error ? err.message : String(err);
      console.log(`✗ ${path} → ${redactStringForLogs(message)}`);
    }
  }

  if (failures > 0) {
    console.error(`\nPreview smoke failed (${failures} path(s)).`);
    process.exit(1);
  }

  console.log("\nPreview smoke passed (identity + HTTP reachability).");
  console.log("Run full matrix via docs/FOOTBALL_BETA_SMOKE_TEST.md against SITE_URL.");
}

main().catch((err) => {
  console.error(
    redactStringForLogs(err instanceof Error ? err.message : String(err)),
  );
  process.exit(1);
});
