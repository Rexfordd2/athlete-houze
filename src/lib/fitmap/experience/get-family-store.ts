import "server-only";

import { isDbConfigured } from "@/lib/deployment";
import { resolveRecruitingBoardSessionStoreMode } from "@/lib/recruiting-board/session-store-mode";
import { createDrizzleFitMapFamilyStore } from "./family-store-drizzle";
import { createMemoryFitMapFamilyStore } from "./family-store-memory";
import type { FitMapFamilyStore } from "./family-store.types";

let cached: FitMapFamilyStore | null = null;
let cachedMode: string | null = null;

export function getFitMapFamilyStore(): FitMapFamilyStore {
  const mode = resolveRecruitingBoardSessionStoreMode();
  if (cached && cachedMode === mode) return cached;
  if (mode === "db" && isDbConfigured()) {
    cached = createDrizzleFitMapFamilyStore();
  } else {
    cached = createMemoryFitMapFamilyStore();
  }
  cachedMode = mode;
  return cached;
}

export function resetFitMapFamilyStoreForTests(): void {
  cached = null;
  cachedMode = null;
}
