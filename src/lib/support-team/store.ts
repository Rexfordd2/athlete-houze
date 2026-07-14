import "server-only";

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { SupportTeamState } from "./types";
import { createEmptySupportTeamState } from "./engine";

const STORE_DIR = path.join(process.cwd(), ".data", "support-team");

/** In-memory overlay for tests — keyed by athleteId. */
const memoryStores = new Map<string, SupportTeamState>();
let useMemoryOnly = false;

export function useSupportTeamMemoryStoreForTests(enabled = true): void {
  useMemoryOnly = enabled;
  if (enabled) memoryStores.clear();
}

export function resetSupportTeamStoreForTests(): void {
  memoryStores.clear();
}

function filePath(athleteId: string): string {
  return path.join(STORE_DIR, `${athleteId}.json`);
}

async function ensureDir(): Promise<void> {
  await mkdir(STORE_DIR, { recursive: true });
}

export async function loadSupportTeamState(
  athleteId: string,
  defaults?: { athleteDisplayName?: string; isYouth?: boolean },
): Promise<SupportTeamState> {
  if (useMemoryOnly || memoryStores.has(athleteId)) {
    const existing = memoryStores.get(athleteId);
    if (existing) return structuredClone(existing);
    const created = createEmptySupportTeamState({
      athleteId,
      athleteDisplayName: defaults?.athleteDisplayName ?? "Athlete",
      isYouth: defaults?.isYouth,
    });
    memoryStores.set(athleteId, created);
    return structuredClone(created);
  }

  try {
    const raw = await readFile(filePath(athleteId), "utf8");
    const parsed = JSON.parse(raw) as SupportTeamState;
    memoryStores.set(athleteId, parsed);
    return structuredClone(parsed);
  } catch {
    const created = createEmptySupportTeamState({
      athleteId,
      athleteDisplayName: defaults?.athleteDisplayName ?? "Athlete",
      isYouth: defaults?.isYouth ?? false,
    });
    memoryStores.set(athleteId, created);
    return structuredClone(created);
  }
}

export async function saveSupportTeamState(
  state: SupportTeamState,
): Promise<void> {
  state.updatedAt = new Date().toISOString();
  memoryStores.set(state.athleteId, structuredClone(state));
  if (useMemoryOnly) return;

  try {
    await ensureDir();
    const target = filePath(state.athleteId);
    const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temp, JSON.stringify(state, null, 2), "utf8");
    await rename(temp, target);
  } catch {
    // Cloudflare Workers / read-only preview FS: keep in-memory state for the
    // isolate lifetime instead of crashing SSR (parent invite UX still works).
  }
}

export async function withSupportTeamState<T>(
  athleteId: string,
  defaults: { athleteDisplayName?: string; isYouth?: boolean } | undefined,
  mutate: (state: SupportTeamState) => T | Promise<T>,
): Promise<T> {
  const state = await loadSupportTeamState(athleteId, defaults);
  const result = await mutate(state);
  await saveSupportTeamState(state);
  return result;
}
