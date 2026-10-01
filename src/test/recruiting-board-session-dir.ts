import { mkdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  RECRUITING_BOARD_SESSION_DIR_ENV,
  withFsLockRetry,
} from "@/lib/recruiting-board/session-store-fs-path";

/**
 * Isolate filesystem session-store tests onto a unique temp directory so
 * parallel Vitest workers never share/wipe `.data/recruiting-board-sessions`.
 */
export async function createUniqueRecruitingBoardSessionDir(
  label = "vitest",
): Promise<string> {
  const dir = path.join(
    os.tmpdir(),
    `athlete-houze-${label}-${process.pid}-${randomUUID()}`,
  );
  await mkdir(dir, { recursive: true });
  process.env[RECRUITING_BOARD_SESSION_DIR_ENV] = dir;
  return dir;
}

export async function removeRecruitingBoardSessionDir(
  dir: string | undefined,
): Promise<void> {
  if (!dir) return;
  await withFsLockRetry(() => rm(dir, { recursive: true, force: true }));
}
