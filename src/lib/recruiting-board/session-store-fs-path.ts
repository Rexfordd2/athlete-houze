import path from "node:path";

/** Optional override used by tests / isolated local runs. Default remains project `.data`. */
export const RECRUITING_BOARD_SESSION_DIR_ENV = "RECRUITING_BOARD_SESSION_DIR";

export function resolveRecruitingBoardSessionDir(
  env: Record<string, string | undefined> = process.env,
  cwd: string = process.cwd(),
): string {
  const override = env[RECRUITING_BOARD_SESSION_DIR_ENV]?.trim();
  if (override) {
    return path.resolve(override);
  }
  return path.join(cwd, ".data", "recruiting-board-sessions");
}

export function isRetryableFsLockError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String((error as { code?: unknown }).code) : "";
  return code === "EPERM" || code === "EBUSY" || code === "ENOTEMPTY";
}

/** Bounded backoff for Windows file-lock races during rename/rmdir/mkdir. */
export async function withFsLockRetry<T>(
  operation: () => Promise<T>,
  options?: { attempts?: number; baseDelayMs?: number },
): Promise<T> {
  const attempts = options?.attempts ?? 5;
  const baseDelayMs = options?.baseDelayMs ?? 25;
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isRetryableFsLockError(error) || attempt === attempts - 1) {
        throw error;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, baseDelayMs * (attempt + 1)),
      );
    }
  }
  throw lastError;
}
