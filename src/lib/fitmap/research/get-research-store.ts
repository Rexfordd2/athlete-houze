import "server-only";

import { isDbConfigured } from "@/lib/deployment";
import { resolveRecruitingBoardSessionStoreMode } from "@/lib/recruiting-board/session-store-mode";
import { createDrizzleFitMapResearchStore } from "./store-drizzle";
import { createMemoryFitMapResearchStore } from "./store-memory";
import type { FitMapResearchStore } from "./store.types";

let cached: FitMapResearchStore | null = null;
let cachedMode: string | null = null;

export function getFitMapResearchStore(): FitMapResearchStore {
  const mode = resolveRecruitingBoardSessionStoreMode();
  if (cached && cachedMode === mode) return cached;

  if (mode === "db" && isDbConfigured()) {
    cached = createDrizzleFitMapResearchStore();
  } else {
    cached = createMemoryFitMapResearchStore();
  }
  cachedMode = mode;
  return cached;
}

export function resetFitMapResearchStoreForTests(): void {
  cached = null;
  cachedMode = null;
}

export type { FitMapResearchStore } from "./store.types";
