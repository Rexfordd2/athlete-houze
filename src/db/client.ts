import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

let client: ReturnType<typeof postgres> | null = null;
let database: ReturnType<typeof drizzle<typeof schema>> | null = null;

function createDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }
  // Fail fast on Workers/preview when Postgres is unreachable instead of
  // hanging until the runtime cancels the request (~60s).
  client = postgres(connectionString, {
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

export type DbExecutor = DbClient | Parameters<Parameters<DbClient["transaction"]>[0]>[0];
