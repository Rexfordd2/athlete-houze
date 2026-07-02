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
  client = postgres(connectionString, { prepare: false });
  database = drizzle(client, { schema });
  return database;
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
