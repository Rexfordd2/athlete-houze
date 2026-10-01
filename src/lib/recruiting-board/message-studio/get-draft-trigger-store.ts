import "server-only";

import { isDbConfigured } from "@/lib/deployment";
import { resolveRecruitingBoardSessionStoreMode } from "@/lib/recruiting-board/session-store-mode";
import { createDrizzleDraftTriggerStore } from "./draft-trigger-store-drizzle";
import {
  createMemoryDraftTriggerStore,
  resetMemoryDraftTriggerStoreForTests as resetMemory,
  type DraftTriggerStore,
} from "./draft-trigger-store";

let cached: DraftTriggerStore | null = null;
let cachedMode: string | null = null;

export function getDraftTriggerStore(): DraftTriggerStore {
  const mode = resolveRecruitingBoardSessionStoreMode();
  if (cached && cachedMode === mode) return cached;
  cached =
    mode === "db" && isDbConfigured()
      ? createDrizzleDraftTriggerStore()
      : createMemoryDraftTriggerStore();
  cachedMode = mode;
  return cached;
}

export function resetDraftTriggerStoreForTests(): void {
  cached = null;
  cachedMode = null;
  resetMemory();
}
