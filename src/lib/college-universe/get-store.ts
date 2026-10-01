import "server-only";

import { isDbConfigured } from "@/lib/deployment";
import { resolveRecruitingBoardSessionStoreMode } from "@/lib/recruiting-board/session-store-mode";
import { createDrizzleCollegeUniverseStore } from "./store-drizzle";
import { createMemoryCollegeUniverseStore } from "./store-memory";
import type { CollegeUniverseStore } from "./store.types";

let cached: CollegeUniverseStore | null = null;
let cachedMode: string | null = null;

export function getCollegeUniverseStore(): CollegeUniverseStore {
  const mode = resolveRecruitingBoardSessionStoreMode();
  if (cached && cachedMode === mode) return cached;
  if (mode === "db" && isDbConfigured()) {
    cached = createDrizzleCollegeUniverseStore();
  } else {
    cached = createMemoryCollegeUniverseStore();
  }
  cachedMode = mode;
  return cached;
}

export function resetCollegeUniverseStoreForTests(): void {
  cached = null;
  cachedMode = null;
}

export type { CollegeUniverseStore } from "./store.types";
