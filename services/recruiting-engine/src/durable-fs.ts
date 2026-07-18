/**
 * Atomic filesystem helpers for durable recruiting-engine job state.
 * One-instance pilot only — not safe for multiple replicas.
 */
import { mkdir, readFile, rename, writeFile, readdir } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";

export async function ensureDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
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
  await rename(tmp, filePath);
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
