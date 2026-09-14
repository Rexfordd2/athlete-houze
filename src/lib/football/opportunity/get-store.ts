import "server-only";

import { isDbConfigured } from "@/lib/deployment";
import { resolveRecruitingBoardSessionStoreMode } from "@/lib/recruiting-board/session-store-mode";
import { createDrizzleOpportunityMomentumStore } from "./store-drizzle";
import {
  createMemoryOpportunityMomentumStore,
  resetMemoryOpportunityMomentumStoreForTests as resetMemory,
} from "./store-memory";
import type { OpportunityMomentumStore } from "./store.types";

let cached: OpportunityMomentumStore | null = null;
let cachedMode: string | null = null;

export function getOpportunityMomentumStore(): OpportunityMomentumStore {
  const mode = resolveRecruitingBoardSessionStoreMode();
  if (cached && cachedMode === mode) return cached;
  cached =
    mode === "db" && isDbConfigured()
      ? createDrizzleOpportunityMomentumStore()
      : createMemoryOpportunityMomentumStore();
  cachedMode = mode;
  return cached;
}

export function resetOpportunityMomentumStoreForTests(): void {
  cached = null;
  cachedMode = null;
  resetMemory();
}
