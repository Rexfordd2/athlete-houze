import { isHostedRuntime, isLoopbackPostgresHost } from "@/db/loopback-connect-timeout";

const LOCAL_APP_ENVS = new Set(["local", "development", "test"]);
export const EXPECTED_TRANSFER_DATABASE = "athlete_houze_transfer_dev";

type RuntimeEnv = Record<string, string | undefined>;

/** Positive local classification. Preview, production, and unknown values are refused. */
export function localDevelopmentRuntime(env: RuntimeEnv): boolean {
  if (isHostedRuntime(env)) return false;
  const appEnv = env.APP_ENV?.trim();
  return Boolean(appEnv && LOCAL_APP_ENVS.has(appEnv));
}

/** Loopback host plus the disposable database name. The name alone is not enough. */
export function disposableLoopbackDatabase(raw: string | undefined): boolean {
  if (!raw) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") return false;
  if (!isLoopbackPostgresHost(raw)) return false;
  if (url.search || url.hash) return false;
  return decodeURIComponent(url.pathname.replace(/^\//, "")) === EXPECTED_TRANSFER_DATABASE;
}

export function recruitingTransferRehearsalAllowed(env: RuntimeEnv): boolean {
  return (
    env.AH_RECRUITING_TRANSFER_MODE === "development" &&
    localDevelopmentRuntime(env) &&
    disposableLoopbackDatabase(env.DATABASE_URL)
  );
}

/** Server start refuses a forced-on rehearsal outside verified local development. */
export function assertRecruitingTransferStartup(env: RuntimeEnv = process.env): void {
  if (env.AH_RECRUITING_TRANSFER_MODE !== "development") return;
  if (!recruitingTransferRehearsalAllowed(env)) {
    throw new Error("Recruiting transfer is disabled");
  }
}
