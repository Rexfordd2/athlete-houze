"use client";

import {
  SCHOOL_COMPARISON_MAX,
  sanitizeComparisonSelectionIds,
} from "./school-comparison";
import type { RecruitingTarget } from "./types";

const COMPARISON_STORAGE_PREFIX =
  "athlete-houze-recruiting-board-school-comparison:";
const COMPARISON_SYNC_EVENT =
  "athlete-houze-recruiting-board-school-comparison-sync";

function storageKey(sessionId: string): string {
  return `${COMPARISON_STORAGE_PREFIX}${sessionId}`;
}

function notifyComparisonChange(sessionId: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(COMPARISON_SYNC_EVENT, { detail: { sessionId } }),
  );
}

export function readComparisonSelectionIds(sessionId: string): string[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(storageKey(sessionId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string" && id.length > 0);
  } catch {
    return [];
  }
}

export function writeComparisonSelectionIds(
  sessionId: string,
  ids: string[],
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    storageKey(sessionId),
    JSON.stringify(ids.slice(0, SCHOOL_COMPARISON_MAX)),
  );
  notifyComparisonChange(sessionId);
}

export function getValidatedComparisonSelection(
  sessionId: string,
  safeTargets: RecruitingTarget[],
  options?: { persistCleanup?: boolean },
): string[] {
  const raw = readComparisonSelectionIds(sessionId);
  const validated = sanitizeComparisonSelectionIds(raw, safeTargets);
  if (
    options?.persistCleanup &&
    (validated.length !== raw.length ||
      validated.some((id, index) => id !== raw[index]))
  ) {
    writeComparisonSelectionIds(sessionId, validated);
  }
  return validated;
}

export function setComparisonSelectionIds(
  sessionId: string,
  ids: string[],
  safeTargets: RecruitingTarget[],
): string[] {
  const validated = sanitizeComparisonSelectionIds(ids, safeTargets);
  writeComparisonSelectionIds(sessionId, validated);
  return validated;
}

export function getComparisonSelectionServerSnapshot(): string[] {
  return [];
}

export function subscribeToComparisonSelection(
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
  window.addEventListener(COMPARISON_SYNC_EVENT, handleChange);
  return () => {
    window.removeEventListener("storage", handleChange);
    window.removeEventListener(COMPARISON_SYNC_EVENT, handleChange);
  };
}
