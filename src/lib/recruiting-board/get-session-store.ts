import "server-only";

import { isDbConfigured } from "@/lib/deployment";
import { isCloudflareWorkersRuntime } from "@/lib/recruiting-board/recruiting-engine-mode";
import { getDrizzleRecruitingSessionStore } from "./session-store-drizzle";
import { filesystemRecruitingSessionStore } from "./session-store-fs";
import {
  resolveRecruitingBoardSessionStoreMode,
  resolveRecruitingBoardStorage,
  getRecruitingBoardSessionStoreWarning,
  RecruitingBoardStorageConfigError,
} from "./session-store-mode";
import type {
  RecruitingBoardStorageBackend,
  RecruitingSessionStore,
} from "./session-store.types";

export {
  resolveRecruitingBoardSessionStoreMode,
  resolveRecruitingBoardStorage,
  getRecruitingBoardSessionStoreWarning,
  RecruitingBoardStorageConfigError,
};

let cachedStore: RecruitingSessionStore | null = null;
let cachedBackend: RecruitingBoardStorageBackend | null = null;

export function getRecruitingSessionStore(): RecruitingSessionStore {
  const backend = resolveRecruitingBoardSessionStoreMode();
  const warning = getRecruitingBoardSessionStoreWarning(backend);
  if (warning) {
    console.warn(`[recruiting-board] ${warning}`);
  }
  if (cachedStore && cachedBackend === backend) {
    return cachedStore;
  }

  if (backend === "db" && !isDbConfigured()) {
    throw new RecruitingBoardStorageConfigError(
      "Recruiting board db session store requires DATABASE_URL.",
    );
  }

  if (backend !== "db" && isCloudflareWorkersRuntime()) {
    throw new RecruitingBoardStorageConfigError(
      "Filesystem recruiting session store is not available on Cloudflare Workers.",
    );
  }

  cachedBackend = backend;
  cachedStore =
    backend === "db"
      ? getDrizzleRecruitingSessionStore()
      : filesystemRecruitingSessionStore;
  return cachedStore;
}

export function resetRecruitingSessionStoreForTests(): void {
  cachedStore = null;
  cachedBackend = null;
}
