"use client";

const OPENED_SOURCES_STORAGE_PREFIX = "athlete-houze-recruiting-board-opened-sources:";
const OPENED_SOURCES_SYNC_EVENT = "athlete-houze-recruiting-board-opened-sources-sync";

function storageKey(sessionId: string): string {
  return `${OPENED_SOURCES_STORAGE_PREFIX}${sessionId}`;
}

function notifyOpenedSourcesChange(sessionId: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPENED_SOURCES_SYNC_EVENT, { detail: { sessionId } }));
}

export function readOpenedSourceIds(sessionId: string): Set<string> {
  if (typeof window === "undefined") return new Set();

  try {
    const raw = window.localStorage.getItem(storageKey(sessionId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === "string" && id.length > 0));
  } catch {
    return new Set();
  }
}

let openedSourcesSnapshotCache: {
  sessionId: string;
  signature: string;
  snapshot: Set<string>;
} | null = null;

function openedSourcesSignature(ids: Set<string>): string {
  return [...ids].sort().join("\0");
}

export function getOpenedSourceIdsSnapshot(sessionId: string): Set<string> {
  const ids = readOpenedSourceIds(sessionId);
  const signature = openedSourcesSignature(ids);
  if (
    openedSourcesSnapshotCache?.sessionId === sessionId &&
    openedSourcesSnapshotCache.signature === signature
  ) {
    return openedSourcesSnapshotCache.snapshot;
  }

  const snapshot = new Set(ids);
  openedSourcesSnapshotCache = { sessionId, signature, snapshot };
  return snapshot;
}

export function addOpenedSourceId(sessionId: string, targetId: string): void {
  if (typeof window === "undefined") return;

  const next = readOpenedSourceIds(sessionId);
  next.add(targetId);
  window.localStorage.setItem(storageKey(sessionId), JSON.stringify([...next]));
  openedSourcesSnapshotCache = null;
  notifyOpenedSourcesChange(sessionId);
}

const EMPTY_OPENED_SOURCE_IDS: Set<string> = new Set();

export function getOpenedSourceIdsServerSnapshot(): Set<string> {
  return EMPTY_OPENED_SOURCE_IDS;
}

export function subscribeToOpenedSourceIds(
  sessionId: string,
  onStoreChange: () => void,
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleChange = (event: Event) => {
    if (event.type === "storage") {
      onStoreChange();
      return;
    }
    const detail = (event as CustomEvent<{ sessionId?: string }>).detail;
    if (!detail?.sessionId || detail.sessionId === sessionId) {
      onStoreChange();
    }
  };

  window.addEventListener("storage", handleChange);
  window.addEventListener(OPENED_SOURCES_SYNC_EVENT, handleChange);
  return () => {
    window.removeEventListener("storage", handleChange);
    window.removeEventListener(OPENED_SOURCES_SYNC_EVENT, handleChange);
  };
}
