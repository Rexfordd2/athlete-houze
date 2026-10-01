/**
 * Atomic filesystem helpers for durable recruiting-engine job state.
 * One-instance pilot only — not safe for multiple replicas.
 */
import {
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile,
  readdir,
} from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";

export async function ensureDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
}

function isWindowsReplaceRace(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  const code = String((error as { code?: unknown }).code);
  // Windows cannot replace an existing destination via rename; concurrent
  // antivirus/indexer locks often surface as EPERM / EBUSY / EACCES.
  return code === "EPERM" || code === "EEXIST" || code === "EBUSY" || code === "EACCES";
}

async function replaceFile(tmp: string, filePath: string): Promise<void> {
  try {
    await rename(tmp, filePath);
    return;
  } catch (error) {
    if (process.platform !== "win32" || !isWindowsReplaceRace(error)) {
      throw error;
    }
  }

  // Windows fallback: move destination aside, then promote the temp file.
  // Bounded retries cover transient AV/indexer locks during parallel tests.
  const backup = `${filePath}.${process.pid}.${randomBytes(4).toString("hex")}.bak`;
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      try {
        await rename(filePath, backup);
      } catch (moveError) {
        const code =
          moveError && typeof moveError === "object" && "code" in moveError
            ? String((moveError as { code?: unknown }).code)
            : "";
        if (code !== "ENOENT") throw moveError;
      }
      await rename(tmp, filePath);
      try {
        await unlink(backup);
      } catch {
        // Backup cleanup is best-effort; primary write already succeeded.
      }
      return;
    } catch (error) {
      lastError = error;
      if (!isWindowsReplaceRace(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 15 * (attempt + 1)));
    }
  }
  throw lastError;
}

/** Write JSON via temp file + rename so readers never see partial JSON. */
export async function writeJsonAtomic(
  filePath: string,
  value: unknown,
): Promise<void> {
  await ensureDir(path.dirname(filePath));
  const tmp = `${filePath}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  const payload = `${JSON.stringify(value, null, 0)}\n`;
  await writeFile(tmp, payload, { encoding: "utf8" });
  await replaceFile(tmp, filePath);
}

export async function readJsonFile<T>(
  filePath: string,
): Promise<{ ok: true; value: T } | { ok: false; reason: "missing" | "corrupt" }> {
  try {
    const raw = await readFile(filePath, "utf8");
    return { ok: true, value: JSON.parse(raw) as T };
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "ENOENT") return { ok: false, reason: "missing" };
    return { ok: false, reason: "corrupt" };
  }
}

export async function listJsonFiles(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir);
    return entries.filter((name) => name.endsWith(".json"));
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "ENOENT") return [];
    throw error;
  }
}
