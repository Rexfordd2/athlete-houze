import "server-only";

import { isDbConfigured } from "@/lib/deployment";
import { resolveRecruitingBoardSessionStoreMode } from "@/lib/recruiting-board/session-store-mode";
import { createDrizzleProgramFootballObservationStore } from "./store-drizzle";
import {
  createMemoryProgramFootballObservationStore,
  resetMemoryProgramFootballObservationStoreForTests as resetMemory,
} from "./store-memory";
import type { ProgramFootballObservationStore } from "./store.types";

let cached: ProgramFootballObservationStore | null = null;
let cachedMode: string | null = null;

export function getProgramFootballObservationStore(): ProgramFootballObservationStore {
  const mode = resolveRecruitingBoardSessionStoreMode();
  if (cached && cachedMode === mode) return cached;
  cached =
    mode === "db" && isDbConfigured()
      ? createDrizzleProgramFootballObservationStore()
      : createMemoryProgramFootballObservationStore();
  cachedMode = mode;
  return cached;
}

export function resetProgramFootballObservationStoreForTests(): void {
  cached = null;
  cachedMode = null;
  resetMemory();
}
