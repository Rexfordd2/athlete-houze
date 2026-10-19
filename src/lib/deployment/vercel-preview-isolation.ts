/**
 * Fail closed when a Git-linked Vercel Preview could reach production data
 * or live Clerk users.
 *
 * This module stays free of Node built-ins. Next bundles `instrumentation.ts`
 * with webpack, which cannot load `node:fs` or `node:crypto` from the schema
 * upgrade planner.
 */

const PRODUCTION_HOST_MARKERS = ["ep-rough-shadow-adoal8x9"];
const PRODUCTION_DATABASE_NAME = "neondb";
const ARCHIVED_PREVIEW_HOST_FAMILY = "ep-spring-base-atxgcqmq";
const ARCHIVED_PREVIEW_DATABASE = "athlete_houze_football_beta_preview";
export const VERCEL_PREVIEW_QA_DATABASE = "athlete_houze_p3_qa";

function databaseParts(connectionString: string): { host: string; database: string } {
  const trimmed = connectionString.trim();
  if (!/^postgres(?:ql)?:\/\//i.test(trimmed)) {
    throw new Error("unparsed");
  }
  const withoutScheme = trimmed.replace(/^postgres(?:ql)?:\/\//i, "");
  const queryIndex = withoutScheme.indexOf("?");
  const beforeQuery = queryIndex === -1 ? withoutScheme : withoutScheme.slice(0, queryIndex);
  const params = new URLSearchParams(queryIndex === -1 ? "" : withoutScheme.slice(queryIndex + 1));
  const at = beforeQuery.lastIndexOf("@");
  const rest = at === -1 ? beforeQuery : beforeQuery.slice(at + 1);
  const slash = rest.indexOf("/");
  const hostPort = slash === -1 ? rest : rest.slice(0, slash);
  const database = decodeURIComponent((slash === -1 ? "" : rest.slice(slash + 1)).split("/")[0] ?? "")
    .trim()
    .toLowerCase();
  const socket = params.get("host")?.trim() ?? "";
  const socketHost = socket.startsWith("/") || socket.endsWith(".sock") ? socket.toLowerCase() : "";
  const host = (socketHost || hostPort.split(":")[0] || "").trim().toLowerCase();
  if (!host && !database) throw new Error("unparsed");
  return { host, database };
}

export function vercelPreviewIsolationFailures(
  env: Record<string, string | undefined>,
): string[] {
  if (env.VERCEL_ENV?.trim().toLowerCase() !== "preview") return [];
  const failures: string[] = [];
  const url = env.DATABASE_URL?.trim();
  if (!url) {
    failures.push("REFUSE: Vercel preview DATABASE_URL is missing");
  } else {
    try {
      const locator = databaseParts(url);
      const production =
        PRODUCTION_HOST_MARKERS.some((marker) => locator.host.includes(marker)) ||
        locator.database === PRODUCTION_DATABASE_NAME;
      if (production) {
        failures.push("REFUSE: Vercel preview database is production");
      } else if (
        locator.host.includes(ARCHIVED_PREVIEW_HOST_FAMILY) ||
        locator.database === ARCHIVED_PREVIEW_DATABASE
      ) {
        failures.push("REFUSE: Vercel preview database is the archived football-beta preview");
      } else if (locator.database !== VERCEL_PREVIEW_QA_DATABASE) {
        failures.push("REFUSE: Vercel preview database is not athlete_houze_p3_qa");
      }
    } catch {
      failures.push("REFUSE: Vercel preview DATABASE_URL could not be classified");
    }
  }

  const secret = env.CLERK_SECRET_KEY?.trim() ?? "";
  const publishable =
    env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() ?? env.CLERK_PUBLISHABLE_KEY?.trim() ?? "";
  if (secret.startsWith("sk_live_") || publishable.startsWith("pk_live_")) {
    failures.push("REFUSE: Vercel preview is configured with live Clerk keys");
  } else {
    if (secret && !secret.startsWith("sk_test_")) {
      failures.push("REFUSE: Vercel preview Clerk secret is not a development test key");
    }
    if (publishable && !publishable.startsWith("pk_test_")) {
      failures.push("REFUSE: Vercel preview Clerk publishable key is not a development test key");
    }
  }
  return failures;
}

export function assertVercelPreviewIsolation(
  env: Record<string, string | undefined> = process.env,
): void {
  const failures = vercelPreviewIsolationFailures(env);
  if (failures.length === 0) return;
  throw new Error(failures.join("\n"));
}
