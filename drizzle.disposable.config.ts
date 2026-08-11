import { defineConfig } from "drizzle-kit";

/** Disposable-only migrate/push target — never point at production. */
export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: "postgresql://postgres:postgres@127.0.0.1:55433/athlete_houze_beta_tmp",
  },
});
