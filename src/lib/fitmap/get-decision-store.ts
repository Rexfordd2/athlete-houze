import "server-only";

import { isDbConfigured } from "@/lib/deployment";
import { resolveRecruitingBoardSessionStoreMode } from "@/lib/recruiting-board/session-store-mode";
import { createDrizzleFitMapDecisionStore } from "./store-drizzle";
import { createMemoryFitMapDecisionStore } from "./store-memory";
import type { FitMapDecisionStore } from "./store.types";

let cached: FitMapDecisionStore | null = null;
let cachedMode: string | null = null;

export function getFitMapDecisionStore(): FitMapDecisionStore {
  const mode = resolveRecruitingBoardSessionStoreMode();
  if (cached && cachedMode === mode) return cached;

  if (mode === "db" && isDbConfigured()) {
    cached = createDrizzleFitMapDecisionStore();
  } else {
    cached = createMemoryFitMapDecisionStore();
  }
  cachedMode = mode;
  return cached;
}

export function resetFitMapDecisionStoreForTests(): void {
  cached = null;
  cachedMode = null;
}

export type { FitMapDecisionStore } from "./store.types";
