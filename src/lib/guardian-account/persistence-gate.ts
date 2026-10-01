/**
 * Production persistence gate for guardian-controlled private profiles.
 *
 * This phase does not authorize production migrations. The in-memory adapter
 * is for tests only and must never be treated as production persistence.
 */

import type { MigrationPersistenceStatus } from "./types";

export type PersistenceGateEnv = {
  NODE_ENV?: string;
  APP_ENV?: string;
  DATABASE_URL?: string;
  /** Explicit operator gate — never default true. */
  GUARDIAN_ACCOUNT_PRODUCTION_PERSISTENCE_READY?: string;
  /** Explicit migration authorization — never default true. */
  GUARDIAN_ACCOUNT_MIGRATION_AUTHORIZED?: string;
};

export type PersistenceGateResult = {
  available: boolean;
  migrationStatus: MigrationPersistenceStatus;
  reasonCodes: string[];
  explanation: string;
  /** Always false in this foundation — memory adapter is test-only. */
  memoryAdapterIsProduction: false;
};

function isExactTrue(value: string | undefined): boolean {
  return value?.trim() === "true";
}

/**
 * Production private persistence is available only when every explicit gate
 * is true AND a database URL is present. Defaults fail closed.
 */
export function evaluateProductionPersistenceGate(
  env: PersistenceGateEnv = process.env,
): PersistenceGateResult {
  const migrationAuthorized = isExactTrue(env.GUARDIAN_ACCOUNT_MIGRATION_AUTHORIZED);
  const persistenceReady = isExactTrue(
    env.GUARDIAN_ACCOUNT_PRODUCTION_PERSISTENCE_READY,
  );
  const hasDatabase = Boolean(env.DATABASE_URL?.trim());

  if (!migrationAuthorized) {
    return {
      available: false,
      migrationStatus: "not_authorized",
      reasonCodes: ["migration_not_authorized"],
      explanation:
        "Production migrations for guardian-controlled accounts are not authorized. Private athlete saving stays closed. The in-memory test adapter is not production persistence.",
      memoryAdapterIsProduction: false,
    };
  }

  if (!persistenceReady || !hasDatabase) {
    return {
      available: false,
      migrationStatus: "schema_proposed",
      reasonCodes: ["production_persistence_unavailable"],
      explanation:
        "Guardian-account production persistence is not ready. Schema is proposed for counsel and migration review only.",
      memoryAdapterIsProduction: false,
    };
  }

  return {
    available: true,
    migrationStatus: "production_ready",
    reasonCodes: [],
    explanation: "Production persistence gates are configured.",
    memoryAdapterIsProduction: false,
  };
}
