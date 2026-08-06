#!/usr/bin/env tsx
/**
 * Read-only: classify which configured DATABASE_URL values point at the
 * production database, using the operator-supplied host fingerprint.
 * Prints booleans only — never a connection string or hostname.
 */
import dotenv from "dotenv";
import {
  databaseHostFingerprint,
  isClassifiedProductionDatabase,
} from "@/lib/deployment/preview-environment";

function loadFile(file: string): Record<string, string> {
  const parsed: Record<string, string> = {};
  dotenv.config({ path: file, processEnv: parsed as NodeJS.ProcessEnv });
  return parsed;
}

const preview = loadFile(".env.preview.local");
const local = loadFile(".env.local");

const productionFingerprint = preview.PRODUCTION_DATABASE_HOST_FINGERPRINT;

console.log(
  `PRODUCTION_DATABASE_HOST_FINGERPRINT configured: ${Boolean(productionFingerprint?.trim())}`,
);
console.log(
  `.env.local DATABASE_URL is production: ${isClassifiedProductionDatabase(local.DATABASE_URL ?? "", productionFingerprint)}`,
);
console.log(
  `.env.preview.local DATABASE_URL is production: ${isClassifiedProductionDatabase(preview.DATABASE_URL ?? "", productionFingerprint)}`,
);
console.log(
  `.env.local host equals .env.preview.local host: ${
    databaseHostFingerprint(local.DATABASE_URL ?? "") ===
    databaseHostFingerprint(preview.DATABASE_URL ?? "")
  }`,
);
