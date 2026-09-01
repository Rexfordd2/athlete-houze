import "server-only";

import { isDbConfigured } from "@/lib/deployment";
import { resolveRecruitingBoardSessionStoreMode } from "@/lib/recruiting-board/session-store-mode";
import { createDrizzleFitMapSnapshotStore } from "./snapshot-store-drizzle";
import { createMemoryFitMapSnapshotStore } from "./snapshot-store-memory";
import type { FitMapSnapshotStore } from "./snapshot-store.types";

let cached: FitMapSnapshotStore | null = null;
let cachedMode: string | null = null;

export function getFitMapSnapshotStore(): FitMapSnapshotStore {
  const mode = resolveRecruitingBoardSessionStoreMode();
  if (cached && cachedMode === mode) return cached;

  if (mode === "db" && isDbConfigured()) {
    cached = createDrizzleFitMapSnapshotStore();
  } else {
    cached = createMemoryFitMapSnapshotStore();
  }
  cachedMode = mode;
  return cached;
}

export function resetFitMapSnapshotStoreForTests(): void {
  cached = null;
  cachedMode = null;
}

export type { FitMapSnapshotStore } from "./snapshot-store.types";
