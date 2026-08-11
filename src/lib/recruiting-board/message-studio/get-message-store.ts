import "server-only";

import { isDbConfigured } from "@/lib/deployment";
import { resolveRecruitingBoardSessionStoreMode } from "../session-store-mode";
import { createDrizzleMessageStore } from "./store-drizzle";
import { createMemoryMessageStore } from "./store-memory";
import type { RecruitingMessageStore } from "./store.types";

let cached: RecruitingMessageStore | null = null;
let cachedMode: string | null = null;

export function getRecruitingMessageStore(): RecruitingMessageStore {
  const mode = resolveRecruitingBoardSessionStoreMode();
  if (cached && cachedMode === mode) return cached;

  if (mode === "db" && isDbConfigured()) {
    cached = createDrizzleMessageStore();
  } else {
    cached = createMemoryMessageStore();
  }
  cachedMode = mode;
  return cached;
}

export function resetRecruitingMessageStoreForTests(): void {
  cached = null;
  cachedMode = null;
}

export {
  MessageConcurrencyError,
  MessageNotFoundError,
  MessageValidationError,
} from "./store.types";
export type { RecruitingMessageStore } from "./store.types";
