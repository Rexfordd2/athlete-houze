import "server-only";

import { isDbConfigured } from "@/lib/deployment";
import { resolveRecruitingBoardSessionStoreMode } from "@/lib/recruiting-board/session-store-mode";
import { createDrizzleFootballIdentityStore } from "./store-drizzle";
import {
  createMemoryFootballIdentityStore,
  resetMemoryFootballIdentityStoreForTests as resetMemory,
} from "./store-memory";
import type { FootballIdentityStore } from "./store.types";

let cached: FootballIdentityStore | null = null;
let cachedMode: string | null = null;

export function getFootballIdentityStore(): FootballIdentityStore {
  const mode = resolveRecruitingBoardSessionStoreMode();
  if (cached && cachedMode === mode) return cached;
  if (mode === "db" && isDbConfigured()) {
    cached = createDrizzleFootballIdentityStore();
  } else {
    cached = createMemoryFootballIdentityStore();
  }
  cachedMode = mode;
  return cached;
}

export function resetFootballIdentityStoreForTests(): void {
  cached = null;
  cachedMode = null;
  resetMemory();
}
