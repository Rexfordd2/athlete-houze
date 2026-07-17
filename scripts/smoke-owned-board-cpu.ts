#!/usr/bin/env tsx
/**
 * Post-deploy owned-board CPU smoke against preview.
 * Hits the board page shell (auth-gated) and public health endpoints.
 * Authenticated board API matrix requires PLAYWRIGHT / User A session cookies —
 * this script verifies zero Worker Error 1102 on unauthenticated shell probes
 * and documents the authenticated follow-up.
 *
 * Never prints secrets.
 */
import { loadPreviewEnv } from "@/lib/deployment/load-preview-env";
import { redactStringForLogs } from "@/lib/deployment";
import {
  PREVIEW_WORKER_NAME,
  PRODUCTION_HOSTS,
} from "@/lib/deployment/preview-environment";

loadPreviewEnv({ override: true });

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

async function probe(
  url: string,
): Promise<{ status: number; body: string; location: string | null }> {
  const res = await fetch(url, {
    redirect: "manual",
    headers: {
      Accept: "application/json,text/html;q=0.9",
      "User-Agent": "athlete-houze-owned-board-cpu-smoke/1.0",
    },
  });
  const body = await res.text();
  return {
    status: res.status,
    body,
    location: res.headers.get("location"),
  };
}

function assertNoWorkerCpuError(body: string, label: string) {
  if (
    /Error 1102|Worker exceeded|exceededResources|CPU time limit/i.test(body)
  ) {
    fail(`${label} returned Worker CPU / Error 1102 content`);
  }
}

async function main() {
  // Prefer the known preview workers.dev host so local SITE_URL apex redirects
  // do not mask Worker CPU probe results.
  const siteUrl =
    process.env.OWNED_BOARD_SMOKE_URL?.trim() ||
    "https://athlete-houze-football-beta-preview.athlete-houze.workers.dev";

  let parsed: URL;
  try {
    parsed = new URL(siteUrl);
  } catch {
    fail("SITE_URL is not a valid URL");
  }

  const host = parsed.hostname.toLowerCase();
  for (const banned of PRODUCTION_HOSTS) {
    if (host === banned || host.endsWith(`.${banned}`)) {
      fail(`SITE_URL host ${host} is a production domain`);
    }
  }

  console.log(`Owned-board CPU smoke against: ${host}`);
  console.log(`Worker expected: ${PREVIEW_WORKER_NAME}\n`);

  const healthUrl = new URL("/api/healthz", parsed).toString();
  const health = await probe(healthUrl);
  console.log(
    `${health.status === 200 ? "✓" : "✗"} /api/healthz → ${health.status}` +
      (health.location ? ` location=${health.location}` : ""),
  );
  if (health.status !== 200) {
    fail(`healthz not 200 (url=${healthUrl})`);
  }
  assertNoWorkerCpuError(health.body, "healthz");

  const isAuthShellStatus = (status: number) =>
    status === 200 ||
    status === 302 ||
    status === 307 ||
    status === 401 ||
    status === 403 ||
    // Clerk protect may existence-hide private dashboard shells as 404.
    status === 404;

  // 10 sequential board-shell probes (auth redirect/404 is OK; CPU error is not)
  let sequentialFailures = 0;
  for (let i = 1; i <= 10; i++) {
    const boardUrl = new URL(
      "/dashboard/recruiting-board/board?session=00000000-0000-4000-8000-000000000000",
      parsed,
    ).toString();
    try {
      const result = await probe(boardUrl);
      assertNoWorkerCpuError(result.body, `sequential board #${i}`);
      const ok = isAuthShellStatus(result.status);
      console.log(
        `${ok ? "✓" : "✗"} sequential board #${i} → ${result.status}`,
      );
      if (!ok) sequentialFailures += 1;
    } catch (err) {
      sequentialFailures += 1;
      console.log(
        `✗ sequential board #${i} → ${redactStringForLogs(
          err instanceof Error ? err.message : String(err),
        )}`,
      );
    }
  }

  // 5 low-concurrency probes
  const concurrent = await Promise.all(
    Array.from({ length: 5 }, async (_, i) => {
      const boardUrl = new URL(
        "/dashboard/recruiting-board/board?session=00000000-0000-4000-8000-000000000000",
        parsed,
      ).toString();
      try {
        const result = await probe(boardUrl);
        assertNoWorkerCpuError(result.body, `concurrent board #${i + 1}`);
        return result.status;
      } catch (err) {
        throw new Error(
          redactStringForLogs(err instanceof Error ? err.message : String(err)),
        );
      }
    }),
  );
  for (const [i, status] of concurrent.entries()) {
    const ok = isAuthShellStatus(status);
    console.log(`${ok ? "✓" : "✗"} concurrent board #${i + 1} → ${status}`);
    if (!ok) sequentialFailures += 1;
  }

  if (sequentialFailures > 0) {
    fail(`Owned-board CPU smoke failed (${sequentialFailures} probe(s))`);
  }

  console.log("\nShell probes passed with zero Error 1102 responses.");
  console.log(
    "Authenticated owned-board ×10 / User A Playwright ×3 remain operator follow-up after deploy.",
  );
}

main().catch((err) => {
  console.error(
    redactStringForLogs(err instanceof Error ? err.message : String(err)),
  );
  process.exit(1);
});
