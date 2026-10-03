import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { drizzle as drizzleNeonHttp } from "drizzle-orm/neon-http";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { isCloudflareWorkersRuntime } from "@/lib/recruiting-board/recruiting-engine-mode";
import { postgresConnectTimeoutSeconds } from "./loopback-connect-timeout";
import * as schema from "./schema";

type DbInstance = ReturnType<typeof drizzle<typeof schema>>;

let database: DbInstance | null = null;
let neonSql: NeonQueryFunction<false, false> | null = null;

/**
 * Cloudflare Workers cannot open raw TCP to Neon. Use the Neon serverless
 * HTTP driver there; keep postgres.js for local Node / Vitest.
 * Public typing stays on the postgres-js Drizzle surface used across the app.
 */
function shouldUseNeonServerless(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.USE_NEON_SERVERLESS === "true") return true;
  if (env.USE_NEON_SERVERLESS === "false") return false;
  if (isCloudflareWorkersRuntime(env)) return true;
  return typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair ===
    "function";
}

function workerSafeDatabaseUrl(connectionString: string): string {
  // channel_binding breaks Neon HTTP from Workers.
  return connectionString
    .replace(/([?&])channel_binding=[^&]*&?/i, "$1")
    .replace(/[?&]$/, "");
}

function getNeonSql(): NeonQueryFunction<false, false> {
  if (!neonSql) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set");
    }
    neonSql = neon(workerSafeDatabaseUrl(connectionString));
  }
  return neonSql;
}

function createDb(): DbInstance {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }

  if (shouldUseNeonServerless()) {
    // Singleton neon HTTP client — avoid Pool/WebSocket and per-call clients
    // that exhaust Cloudflare Worker subrequest limits.
    const sql = getNeonSql();
    database = drizzleNeonHttp(sql, { schema }) as unknown as DbInstance;
    return database;
  }

  const client = postgres(connectionString, {
    prepare: false,
    connect_timeout: postgresConnectTimeoutSeconds(connectionString),
    idle_timeout: 20,
    max: 1,
  });
  database = drizzle(client, { schema });
  return database;
}

/**
 * Race a DB promise so SSR routes can fall back to empty/error UI.
 * The default stays 6 seconds. Athlete Graph and Intelligence pass
 * databaseOperationDeadlineMs so loopback development can outlast connect_timeout.
 */
export async function withDbTimeout<T>(
  promise: Promise<T>,
  ms = 6_000,
  label = "database",
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out after ${ms}ms`)),
          ms,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function getDb() {
  if (!database) {
    return createDb();
  }
  return database;
}

/** Lazy singleton — avoids throwing at import time during build */
export const db = new Proxy({} as ReturnType<typeof createDb>, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance as object, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export type DbClient = ReturnType<typeof getDb>;

export type DbExecutor =
  | DbClient
  | Parameters<Parameters<DbClient["transaction"]>[0]>[0];

/** Test-only: reset singleton between driver-selection cases. */
export function __resetDbClientForTests(): void {
  database = null;
  neonSql = null;
}

export function __shouldUseNeonServerlessForTests(
  env?: Record<string, string | undefined>,
): boolean {
  return shouldUseNeonServerless(env);
}

/** Neon HTTP on Workers has no Drizzle transactions — use sequential claim fallback. */
export function dbSupportsTransactions(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return !shouldUseNeonServerless(env);
}

export function __dbSupportsTransactionsForTests(
  env?: Record<string, string | undefined>,
): boolean {
  return dbSupportsTransactions(env);
}

/** Shared Neon SQL tagged-template client for Workers SELECT workarounds. */
export function getWorkerNeonSql(): NeonQueryFunction<false, false> {
  return getNeonSql();
}
