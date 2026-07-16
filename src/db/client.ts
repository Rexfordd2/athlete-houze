import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle } from "drizzle-orm/postgres-js";
import { Pool } from "@neondatabase/serverless";
import postgres from "postgres";
import { isCloudflareWorkersRuntime } from "@/lib/recruiting-board/recruiting-engine-mode";
import * as schema from "./schema";

type DbInstance = ReturnType<typeof drizzle<typeof schema>>;

let database: DbInstance | null = null;

/**
 * Cloudflare Workers cannot open raw TCP to Neon. Use the Neon serverless
 * WebSocket driver there; keep postgres.js for local Node / Vitest.
 * Public typing stays on the postgres-js Drizzle surface used across the app.
 */
function shouldUseNeonServerless(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.USE_NEON_SERVERLESS === "true") return true;
  if (env.USE_NEON_SERVERLESS === "false") return false;
  if (isCloudflareWorkersRuntime(env)) return true;
  // OpenNext Cloudflare / workerd expose WebSocketPair; Node does not.
  return typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair ===
    "function";
}

function createDb(): DbInstance {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }

  if (shouldUseNeonServerless()) {
    const pool = new Pool({ connectionString });
    // Neon WebSocket Pool is API-compatible for our query/transaction usage;
    // cast keeps the existing DbClient contract without dual-driver generics.
    database = drizzleNeon(pool, { schema }) as unknown as DbInstance;
    return database;
  }

  // Fail fast on misconfigured Node preview instead of hanging (~60s).
  const client = postgres(connectionString, {
    prepare: false,
    connect_timeout: 5,
    idle_timeout: 20,
    max: 1,
  });
  database = drizzle(client, { schema });
  return database;
}

/** Race a DB promise so SSR routes can fall back to empty/error UI. */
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
}

export function __shouldUseNeonServerlessForTests(
  env?: Record<string, string | undefined>,
): boolean {
  return shouldUseNeonServerless(env);
}
