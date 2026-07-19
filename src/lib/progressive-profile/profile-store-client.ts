"use client";

import {
  createEmptyProfileState,
  parseProfileState,
} from "./profile-state";
import type { ProgressiveProfileState } from "./types";

const STORAGE_PREFIX = "athlete-houze-progressive-profile:";
const SYNC_EVENT = "athlete-houze-progressive-profile-sync";
const EMPTY_RAW = "__empty__";
const SERVER_EPOCH = new Date(0);

/**
 * useSyncExternalStore requires referentially stable snapshots when store data
 * has not changed. Always returning a fresh createEmptyProfileState() object
 * (common for new claim handoffs with empty localStorage) triggers React #185.
 */
let profileSnapshotCache: {
  profileKey: string;
  raw: string;
  snapshot: ProgressiveProfileState;
} | null = null;

const serverSnapshotCache = new Map<string, ProgressiveProfileState>();

function storageKey(profileKey: string): string {
  return `${STORAGE_PREFIX}${profileKey}`;
}

function notify(profileKey: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(SYNC_EVENT, { detail: { profileKey } }),
  );
}

function emptyProfileState(profileKey: string): ProgressiveProfileState {
  return createEmptyProfileState(profileKey, SERVER_EPOCH);
}

function cachedSnapshot(
  profileKey: string,
  raw: string,
  snapshot: ProgressiveProfileState,
): ProgressiveProfileState {
  if (
    profileSnapshotCache?.profileKey === profileKey &&
    profileSnapshotCache.raw === raw
  ) {
    return profileSnapshotCache.snapshot;
  }
  profileSnapshotCache = { profileKey, raw, snapshot };
  return snapshot;
}

export function readProgressiveProfileState(
  profileKey: string,
): ProgressiveProfileState {
  if (typeof window === "undefined") {
    return getProgressiveProfileServerSnapshot(profileKey);
  }
  try {
    const raw = window.localStorage.getItem(storageKey(profileKey));
    if (!raw) {
      return cachedSnapshot(profileKey, EMPTY_RAW, emptyProfileState(profileKey));
    }
    if (
      profileSnapshotCache?.profileKey === profileKey &&
      profileSnapshotCache.raw === raw
    ) {
      return profileSnapshotCache.snapshot;
    }
    const parsed = parseProfileState(JSON.parse(raw) as unknown);
    if (!parsed || parsed.profileKey !== profileKey) {
      return cachedSnapshot(profileKey, raw, emptyProfileState(profileKey));
    }
    return cachedSnapshot(profileKey, raw, parsed);
  } catch {
    return cachedSnapshot(profileKey, EMPTY_RAW, emptyProfileState(profileKey));
  }
}

export function writeProgressiveProfileState(
  state: ProgressiveProfileState,
): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(state);
  window.localStorage.setItem(storageKey(state.profileKey), serialized);
  profileSnapshotCache = {
    profileKey: state.profileKey,
    raw: serialized,
    snapshot: state,
  };
  notify(state.profileKey);
}

export function getProgressiveProfileServerSnapshot(
  profileKey: string,
): ProgressiveProfileState {
  const cached = serverSnapshotCache.get(profileKey);
  if (cached) return cached;
  const snapshot = emptyProfileState(profileKey);
  serverSnapshotCache.set(profileKey, snapshot);
  return snapshot;
}

export function subscribeToProgressiveProfile(
  profileKey: string,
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
    const detail = (event as CustomEvent<{ profileKey?: string }>).detail;
    if (!detail?.profileKey || detail.profileKey === profileKey) {
      onStoreChange();
    }
  };

  window.addEventListener("storage", handleChange);
  window.addEventListener(SYNC_EVENT, handleChange);
  return () => {
    window.removeEventListener("storage", handleChange);
    window.removeEventListener(SYNC_EVENT, handleChange);
  };
}

/** Persist intake extras after board build without changing engine payload. */
export function saveIntakeExtrasForSession(
  sessionId: string,
  extras: ProgressiveProfileState["extras"],
  now: Date = new Date(),
): ProgressiveProfileState {
  const current = readProgressiveProfileState(sessionId);
  const next: ProgressiveProfileState = {
    ...current,
    extras: {
      ...current.extras,
      ...extras,
      lastProgressiveTouchAt: now.toISOString(),
    },
    updatedAt: now.toISOString(),
  };
  writeProgressiveProfileState(next);
  return next;
}
