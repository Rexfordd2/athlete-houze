/**
 * postgres.js uses a 5 second connect_timeout by default.
 * A fresh connection through Docker Desktop's published loopback port was
 * measured at about 8 seconds, so that default fails before PostgreSQL
 * accepts the socket. Loopback development therefore uses 20 seconds.
 * Production, preview, and every non-loopback host keep 5 seconds.
 * The database name is not part of this decision.
 */
const DEFAULT_CONNECT_TIMEOUT_SECONDS = 5;
const LOOPBACK_CONNECT_TIMEOUT_SECONDS = 20;

type RuntimeEnv = Record<string, string | undefined>;

function isLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "");
  return host === "127.0.0.1" || host === "localhost" || host === "::1";
}

function isHostedRuntime(env: RuntimeEnv): boolean {
  const appEnv = env.APP_ENV?.trim();
  if (appEnv === "production" || appEnv === "preview" || appEnv === "preview_readonly") {
    return true;
  }
  if (env.NODE_ENV === "production") return true;
  const vercelEnv = env.VERCEL_ENV?.trim();
  return vercelEnv === "production" || vercelEnv === "preview";
}

export function postgresConnectTimeoutSeconds(
  connectionString: string,
  env: RuntimeEnv = process.env,
): number {
  if (isHostedRuntime(env)) return DEFAULT_CONNECT_TIMEOUT_SECONDS;
  try {
    if (isLoopbackHost(new URL(connectionString).hostname)) {
      return LOOPBACK_CONNECT_TIMEOUT_SECONDS;
    }
  } catch {
    return DEFAULT_CONNECT_TIMEOUT_SECONDS;
  }
  return DEFAULT_CONNECT_TIMEOUT_SECONDS;
}
