import { defineConfig } from "drizzle-kit";
import {
  p3DatabaseTargetFailures,
  type P3DatabaseTargetMode,
} from "./src/lib/deployment/p3-preview-isolation";

/**
 * P3 empty-database schema target. Invoked only by
 * `scripts/p3-empty-db-prepare.ts`, which proves the database is empty first.
 *
 * Loads no env file: `.env.local` holds the production URL and
 * `.env.preview.local` holds the frozen football-beta preview URL.
 */
const mode = (process.env.P3_DB_TARGET_MODE?.trim() || "loopback") as P3DatabaseTargetMode;
if (mode !== "loopback" && mode !== "p3-neon-schema") {
  throw new Error("drizzle.p3.config.ts refused: P3_DB_TARGET_MODE must be loopback or p3-neon-schema");
}
const url = process.env.DATABASE_URL?.trim();
const failures = p3DatabaseTargetFailures(url, process.env, mode);
if (failures.length > 0) {
  throw new Error(`drizzle.p3.config.ts refused:\n${failures.join("\n")}`);
}

export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: { url: url! },
});
