"use client";

import {
  createEmptyProfileState,
  parseProfileState,
} from "./profile-state";
import type { ProgressiveProfileState } from "./types";

const STORAGE_PREFIX = "athlete-houze-progressive-profile:";
const SYNC_EVENT = "athlete-houze-progressive-profile-sync";

function storageKey(profileKey: string): string {
  return `${STORAGE_PREFIX}${profileKey}`;
}

function notify(profileKey: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(SYNC_EVENT, { detail: { profileKey } }),
  );
}

export function readProgressiveProfileState(
  profileKey: string,
): ProgressiveProfileState {
  if (typeof window === "undefined") {
    return createEmptyProfileState(profileKey, new Date());
  }
  try {
    const raw = window.localStorage.getItem(storageKey(profileKey));
    if (!raw) return createEmptyProfileState(profileKey, new Date());
    const parsed = parseProfileState(JSON.parse(raw) as unknown);
    if (!parsed || parsed.profileKey !== profileKey) {
      return createEmptyProfileState(profileKey, new Date());
    }
    return parsed;
  } catch {
    return createEmptyProfileState(profileKey, new Date());
  }
}

export function writeProgressiveProfileState(
  state: ProgressiveProfileState,
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKey(state.profileKey), JSON.stringify(state));
  notify(state.profileKey);
}

export function getProgressiveProfileServerSnapshot(
  profileKey: string,
): ProgressiveProfileState {
  return createEmptyProfileState(profileKey, new Date(0));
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
