import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  RECRUITING_BOARD_SESSION_DIR_ENV,
  isRetryableFsLockError,
  resolveRecruitingBoardSessionDir,
  withFsLockRetry,
} from "./session-store-fs-path";
import {
  createUniqueRecruitingBoardSessionDir,
  removeRecruitingBoardSessionDir,
} from "@/test/recruiting-board-session-dir";

describe("recruiting board session dir isolation", () => {
  const previousOverride = process.env[RECRUITING_BOARD_SESSION_DIR_ENV];

  afterEach(() => {
    if (previousOverride === undefined) {
      delete process.env[RECRUITING_BOARD_SESSION_DIR_ENV];
    } else {
      process.env[RECRUITING_BOARD_SESSION_DIR_ENV] = previousOverride;
    }
  });

  it("defaults to project .data path when override is unset", () => {
    delete process.env[RECRUITING_BOARD_SESSION_DIR_ENV];
    expect(resolveRecruitingBoardSessionDir({}, "/repo")).toBe(
      path.join("/repo", ".data", "recruiting-board-sessions"),
    );
  });

  it("resolves an absolute override path", () => {
    const override = path.join(os.tmpdir(), "ah-override-sessions");
    expect(
      resolveRecruitingBoardSessionDir(
        { [RECRUITING_BOARD_SESSION_DIR_ENV]: override },
        "/repo",
      ),
    ).toBe(path.resolve(override));
  });

  it("creates unique temporary directories for sequential runs", async () => {
    const first = await createUniqueRecruitingBoardSessionDir("iso-a");
    const second = await createUniqueRecruitingBoardSessionDir("iso-b");
    expect(first).not.toBe(second);
    expect(first).toContain(os.tmpdir());
    expect(second).toContain(os.tmpdir());
    await removeRecruitingBoardSessionDir(first);
    await removeRecruitingBoardSessionDir(second);
  });

  it("retries bounded EPERM/EBUSY cleanup then succeeds", async () => {
    let attempts = 0;
    const result = await withFsLockRetry(async () => {
      attempts += 1;
      if (attempts < 3) {
        const error = new Error("locked") as NodeJS.ErrnoException;
        error.code = "EPERM";
        throw error;
      }
      return "ok";
    }, { attempts: 5, baseDelayMs: 1 });

    expect(result).toBe("ok");
    expect(attempts).toBe(3);
  });

  it("does not swallow non-lock failures", async () => {
    await expect(
      withFsLockRetry(async () => {
        const error = new Error("boom") as NodeJS.ErrnoException;
        error.code = "ENOENT";
        throw error;
      }, { attempts: 3, baseDelayMs: 1 }),
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("classifies Windows lock codes as retryable", () => {
    for (const code of ["EPERM", "EBUSY", "ENOTEMPTY"] as const) {
      const error = new Error(code) as NodeJS.ErrnoException;
      error.code = code;
      expect(isRetryableFsLockError(error)).toBe(true);
    }
    expect(isRetryableFsLockError(new Error("nope"))).toBe(false);
  });

  it("closes written files before cleaning a unique session dir", async () => {
    const dir = await createUniqueRecruitingBoardSessionDir("cleanup");
    const filePath = path.join(dir, `${randomUUID()}.json`);
    const tempPath = `${filePath}.${process.pid}.tmp`;
    await writeFile(tempPath, JSON.stringify({ ok: true }), "utf8");
    await withFsLockRetry(() => rename(tempPath, filePath));
    await removeRecruitingBoardSessionDir(dir);
    await expect(mkdir(dir, { recursive: true })).resolves.toBeDefined();
    await rm(dir, { recursive: true, force: true });
  });
});

describe("withFsLockRetry timing", () => {
  it("exhausts retries for persistent EPERM", async () => {
    const spy = vi.fn(async () => {
      const error = new Error("still locked") as NodeJS.ErrnoException;
      error.code = "EPERM";
      throw error;
    });
    await expect(
      withFsLockRetry(spy, { attempts: 3, baseDelayMs: 1 }),
    ).rejects.toMatchObject({ code: "EPERM" });
    expect(spy).toHaveBeenCalledTimes(3);
  });
});
