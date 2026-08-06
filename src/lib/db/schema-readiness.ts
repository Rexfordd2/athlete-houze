/**
 * Detects queries that failed because the database schema is behind the
 * application build.
 *
 * Production currently sits at migration `0014` while the application expects
 * `0015`-`0020`. The planned rollout configures Clerk before the migrations are
 * applied, so protected surfaces will briefly query tables and columns that do
 * not exist yet. Those failures must resolve to a controlled "not ready" state
 * rather than an uncontrolled 500 on every request.
 *
 * Fail-closed: an unreadable schema never yields data.
 */

/** `undefined_table` and `undefined_column` from the Postgres error catalogue. */
const MISSING_SCHEMA_SQL_STATES = new Set(["42P01", "42703"]);

const MISSING_SCHEMA_MESSAGE =
  /relation ".+" does not exist|column ".+" does not exist|does not exist at character/i;

function readSqlState(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as { code?: unknown; sqlState?: unknown };
  const code = candidate.code ?? candidate.sqlState;
  return typeof code === "string" ? code : null;
}

/**
 * True when the error indicates a missing table or column.
 * Checks the SQLSTATE first and falls back to the message, because the Neon
 * HTTP driver and postgres.js surface the code on different shapes and some
 * wrappers preserve only the text.
 */
export function isMissingSchemaError(error: unknown): boolean {
  if (!error) return false;

  const sqlState = readSqlState(error);
  if (sqlState && MISSING_SCHEMA_SQL_STATES.has(sqlState)) return true;

  const message = error instanceof Error ? error.message : String(error);
  if (MISSING_SCHEMA_MESSAGE.test(message)) return true;

  // Drivers frequently wrap the driver error; inspect one level down.
  if (error instanceof Error && error.cause && error.cause !== error) {
    return isMissingSchemaError(error.cause);
  }

  return false;
}

/**
 * Raised when a request cannot be served because required migrations are not
 * applied. Carries no schema details so it is safe to surface to a client.
 */
export class SchemaNotReadyError extends Error {
  readonly status = 503 as const;

  constructor(message = "Service is not fully configured yet") {
    super(message);
    this.name = "SchemaNotReadyError";
  }
}

/** Run `operation`, converting missing-schema failures into SchemaNotReadyError. */
export async function withSchemaReadiness<T>(
  operation: () => Promise<T>,
  context: string,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isMissingSchemaError(error)) {
      console.error(
        "[schema] required migration not applied",
        context,
        readSqlState(error) ?? "no-sqlstate",
      );
      throw new SchemaNotReadyError();
    }
    throw error;
  }
}

export function isSchemaNotReadyError(error: unknown): boolean {
  return (
    error instanceof SchemaNotReadyError ||
    (error instanceof Error && error.name === "SchemaNotReadyError")
  );
}
