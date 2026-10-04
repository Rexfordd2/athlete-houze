/**
 * postgres.js uses a 5 second connect_timeout by default.
 * A fresh connection through Docker Desktop's published loopback port was
 * measured at about 8 seconds, so that default fails before PostgreSQL
 * accepts the socket. Loopback development therefore uses 20 seconds.
 * Production, preview, and every non-loopback host keep 5 seconds.
 * Missing, empty, and unknown runtimes also keep 5 seconds.
 * The database name is not part of this decision.
 */
const DEFAULT_CONNECT_TIMEOUT_SECONDS = 5;
const LOOPBACK_CONNECT_TIMEOUT_SECONDS = 20;
/** Query work allowed after a loopback development connection is established. */
export const LOOPBACK_QUERY_MARGIN_MS = 8_000;
const PERMITTED_LOCAL_APP_ENVS = new Set(["local", "development", "test"]);

type RuntimeEnv = Record<string, string | undefined>;

function isLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "");
  return host === "127.0.0.1" || host === "localhost" || host === "::1";
}

export function isHostedRuntime(env: RuntimeEnv): boolean {
  const appEnv = env.APP_ENV?.trim();
  if (appEnv === "production" || appEnv === "preview" || appEnv === "preview_readonly") {
    return true;
  }
  if (env.NODE_ENV === "production") return true;
  const vercelEnv = env.VERCEL_ENV?.trim();
  return vercelEnv === "production" || vercelEnv === "preview";
}

/**
 * Local timeout and transfer rehearsal require a positive runtime.
 * Missing, empty, and unknown values stay on the hosted allowance.
 */
export function isPermittedLocalDevelopmentRuntime(env: RuntimeEnv): boolean {
  if (isHostedRuntime(env)) return false;
  const appEnv = env.APP_ENV?.trim();
  return Boolean(appEnv && PERMITTED_LOCAL_APP_ENVS.has(appEnv));
}

export function isLoopbackPostgresHost(connectionString: string): boolean {
  try {
    return isLoopbackHost(new URL(connectionString).hostname);
  } catch {
    return false;
  }
}

export function postgresConnectTimeoutSeconds(
  connectionString: string,
  env: RuntimeEnv = process.env,
): number {
  if (!isPermittedLocalDevelopmentRuntime(env)) return DEFAULT_CONNECT_TIMEOUT_SECONDS;
  try {
    if (isLoopbackHost(new URL(connectionString).hostname)) {
      return LOOPBACK_CONNECT_TIMEOUT_SECONDS;
    }
  } catch {
    return DEFAULT_CONNECT_TIMEOUT_SECONDS;
  }
  return DEFAULT_CONNECT_TIMEOUT_SECONDS;
}

/**
 * Page deadlines stay at the caller's value for hosted, preview, and production.
 * Loopback development must outlast connect_timeout plus query margin, because
 * Docker's published port can spend most of the 20 second allowance connecting.
 */
export function databaseOperationDeadlineMs(
  connectionString: string | undefined,
  requestedMs: number,
  env: RuntimeEnv = process.env,
): number {
  const connectSeconds = postgresConnectTimeoutSeconds(connectionString ?? "", env);
  if (connectSeconds <= DEFAULT_CONNECT_TIMEOUT_SECONDS) return requestedMs;
  return Math.max(requestedMs, connectSeconds * 1000 + LOOPBACK_QUERY_MARGIN_MS);
}
