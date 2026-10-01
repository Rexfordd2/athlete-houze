import type { SupportTeamState } from "./types";
import { createEmptySupportTeamState } from "./engine";

/**
 * Test-only in-memory state for the support-team engine.
 *
 * Production persistence lives in `repository.ts` on the five migrated
 * stakeholder tables. This module used to write JSON under `.data/support-team`
 * and swallow write failures into isolate memory, which reported "Saved" for
 * writes that never landed. It no longer touches the filesystem and no runtime
 * path imports it — `parent-coach-board.test.ts` asserts that stays true.
 */

const memoryStores = new Map<string, SupportTeamState>();

export function useSupportTeamMemoryStoreForTests(enabled = true): void {
  if (enabled) memoryStores.clear();
}

export function resetSupportTeamStoreForTests(): void {
  memoryStores.clear();
}

export function loadSupportTeamStateForTests(
  athleteId: string,
  defaults?: { athleteDisplayName?: string; isYouth?: boolean },
): SupportTeamState {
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

export function saveSupportTeamStateForTests(state: SupportTeamState): void {
  state.updatedAt = new Date().toISOString();
  memoryStores.set(state.athleteId, structuredClone(state));
}
