import dotenv from "dotenv";
import { defineConfig } from "drizzle-kit";

/**
 * Preview-only migrate/push target.
 * Loads ONLY `.env.preview.local` so `.env.local` production URLs cannot leak in.
 */
dotenv.config({ path: ".env.preview.local", override: true });

const url = process.env.DATABASE_URL?.trim();
if (!url) {
  throw new Error(
    "drizzle.preview.config.ts requires DATABASE_URL in .env.preview.local",
  );
}

const host = new URL(url.replace(/^postgresql:/i, "http:")).hostname.toLowerCase();
const prodFingerprint = process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT?.trim().toLowerCase();
if (prodFingerprint && (host === prodFingerprint || host.endsWith(`.${prodFingerprint}`))) {
  throw new Error(
    "drizzle.preview.config.ts refused: DATABASE_URL host matches PRODUCTION_DATABASE_HOST_FINGERPRINT",
  );
}
if (host.includes("ep-rough-shadow-adoal8x9")) {
  throw new Error(
    "drizzle.preview.config.ts refused: DATABASE_URL host matches known production endpoint family",
  );
}
if (!host.includes("ep-spring-base-atxgcqmq")) {
  throw new Error(
    "drizzle.preview.config.ts refused: DATABASE_URL host is not the football-beta preview project",
  );
}

export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url,
  },
});
