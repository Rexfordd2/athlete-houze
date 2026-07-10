#!/usr/bin/env tsx
/**
 * Local CLI helper: create a safe recruiting board DEV DEMO session
 * without the browser or Python engine.
 *
 * Uses the same createDevSeedRecruitingBoardSession() path as
 * GET /api/recruiting-board/dev-seed.
 *
 * Blocked in production unless ENABLE_RECRUITING_BOARD_DEV_SEED=true.
 */
import "dotenv/config";
import dotenv from "dotenv";
import Module from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config({ path: ".env.local" });

/**
 * CLI demos should work without a reachable Postgres.
 * Prefer json unless the caller explicitly sets RECRUITING_BOARD_SESSION_STORE
 * (or legacy RECRUITING_BOARD_STORAGE). The Next.js API route still uses its own resolver.
 */
if (
  !process.env.RECRUITING_BOARD_SESSION_STORE?.trim() &&
  !process.env.RECRUITING_BOARD_STORAGE?.trim()
) {
  process.env.RECRUITING_BOARD_SESSION_STORE = "json";
}

const stubPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src/test/stubs/server-only.ts",
);

/**
 * tsx/Node resolve `server-only` to a package that throws outside Next.
 * Point it at the same no-op stub Vitest uses so CLI can call server modules.
 */
const ModuleWithResolve = Module as typeof Module & {
  _resolveFilename(
    request: string,
    parent: NodeModule | null,
    isMain: boolean,
    options?: object,
  ): string;
};
const originalResolveFilename = ModuleWithResolve._resolveFilename.bind(Module);
ModuleWithResolve._resolveFilename = function (
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
  options?: object,
) {
  if (request === "server-only") {
    return stubPath;
  }
  return originalResolveFilename(request, parent, isMain, options);
};

async function main() {
  const { assertRecruitingBoardDevSeedEnabled } = await import(
    "@/lib/dev/mvp-guards"
  );
  assertRecruitingBoardDevSeedEnabled();

  const { createDevSeedRecruitingBoardSession } = await import(
    "@/lib/recruiting-board/dev-seed-session"
  );
  const { buildSessionResumeSummary } = await import(
    "@/lib/recruiting-board/session-resume"
  );

  const session = await createDevSeedRecruitingBoardSession();
  const resume = buildSessionResumeSummary(session);
  const sessionQuery = `session=${encodeURIComponent(session.id)}`;
  const draftsHref = `/dashboard/recruiting-board/drafts?${sessionQuery}`;
  const baseUrl = (process.env.SITE_URL ?? "http://localhost:3000").replace(
    /\/$/,
    "",
  );

  console.log("DEV DEMO SESSION — placeholder schools and copy only.");
  console.log("No real coaches, private contact info, or outreach automation.");
  console.log("");
  console.log(`sessionId: ${session.id}`);
  console.log(`isDevDemo: ${resume.isDevDemo === true ? "true" : "false"}`);
  console.log(`status: ${session.status}`);
  console.log("");
  console.log(`board:  ${resume.boardHref}`);
  console.log(`drafts: ${draftsHref}`);
  console.log(`plan:   ${resume.planHref}`);
  console.log("");
  console.log("Open locally:");
  console.log(`  ${baseUrl}${resume.boardHref}`);
  console.log(`  ${baseUrl}${draftsHref}`);
  console.log(`  ${baseUrl}${resume.planHref}`);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`recruiting-board:dev-seed failed: ${message}`);
  process.exit(1);
});
