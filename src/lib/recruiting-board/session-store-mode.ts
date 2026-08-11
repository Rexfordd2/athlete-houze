/**
 * Pure storage-mode resolution for recruiting board sessions.
 * Kept free of DB/fs imports so unit tests can exercise production guards.
 */

export type RecruitingBoardSessionStoreMode = "json" | "db";

/** @deprecated Prefer RecruitingBoardSessionStoreMode; kept for call-site clarity. */
export type RecruitingBoardStorageBackend = RecruitingBoardSessionStoreMode;

export class RecruitingBoardStorageConfigError extends Error {
  readonly code = "RECRUITING_BOARD_STORAGE_CONFIG" as const;

  constructor(message: string) {
    super(message);
    this.name = "RecruitingBoardStorageConfigError";
  }
}

function readExplicitMode(): RecruitingBoardSessionStoreMode | null {
  const primary = process.env.RECRUITING_BOARD_SESSION_STORE?.trim().toLowerCase();
  const legacy = process.env.RECRUITING_BOARD_STORAGE?.trim().toLowerCase();
  const raw = primary || legacy;
  if (!raw) return null;

  if (raw === "json" || raw === "filesystem" || raw === "fs") {
    return "json";
  }
  if (raw === "db" || raw === "drizzle" || raw === "postgres" || raw === "postgresql") {
    return "db";
  }

  throw new RecruitingBoardStorageConfigError(
    `Invalid recruiting board session store "${raw}". Use json or db.`,
  );
}

function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Resolve durable vs local JSON session storage.
 *
 * Rules:
 * - RECRUITING_BOARD_SESSION_STORE=json|db (preferred)
 * - RECRUITING_BOARD_STORAGE=filesystem|drizzle (legacy aliases)
 * - local/dev/test may use json (.data JSON files) for demos only
 * - production-like QA and production must use db + DATABASE_URL
 * - production + json is a hard config error (Workers cannot use .data files)
 */
export function resolveRecruitingBoardSessionStoreMode(): RecruitingBoardSessionStoreMode {
  const explicit = readExplicitMode();
  const nodeEnv = process.env.NODE_ENV;
  const dbConfigured = isDbConfigured();

  if (nodeEnv === "production") {
    if (explicit === "json") {
      throw new RecruitingBoardStorageConfigError(
        "Production cannot use RECRUITING_BOARD_SESSION_STORE=json. " +
          "Cloudflare Workers have no durable local .data filesystem. Set db and DATABASE_URL.",
      );
    }
    if (!dbConfigured) {
      throw new RecruitingBoardStorageConfigError(
        "Production requires DATABASE_URL for recruiting board session storage (db mode).",
      );
    }
    return "db";
  }

  if (explicit === "db") {
    if (!dbConfigured) {
      throw new RecruitingBoardStorageConfigError(
        "RECRUITING_BOARD_SESSION_STORE=db requires DATABASE_URL.",
      );
    }
    return "db";
  }

  if (explicit === "json") {
    return "json";
  }

  if (nodeEnv === "test") {
    return "json";
  }

  if (dbConfigured) {
    return "db";
  }

  return "json";
}

/**
 * Warn when json store is used in production-like setups (external engine / APP_ENV=production).
 * Production NODE_ENV already hard-rejects json; this covers local prod-like QA misconfig.
 */
export function getRecruitingBoardSessionStoreWarning(
  mode: RecruitingBoardSessionStoreMode = resolveRecruitingBoardSessionStoreMode(),
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  if (mode !== "json") return null;
  if (env.NODE_ENV === "test") return null;
  if (env.NODE_ENV === "production") {
    return (
      "RECRUITING_BOARD_SESSION_STORE=json is not allowed in production. " +
      "Use db with DATABASE_URL."
    );
  }
  if (
    env.APP_ENV === "production" ||
    (env.RECRUITING_ENGINE_MODE ?? "").trim().toLowerCase() === "external"
  ) {
    return (
      "Production-like Recruiting Board QA should use RECRUITING_BOARD_SESSION_STORE=db " +
      "(with DATABASE_URL), not json. json is for local demos only."
    );
  }
  return null;
}

/** Legacy name used by existing call sites and tests. */
export function resolveRecruitingBoardStorage(): RecruitingBoardSessionStoreMode {
  return resolveRecruitingBoardSessionStoreMode();
}
