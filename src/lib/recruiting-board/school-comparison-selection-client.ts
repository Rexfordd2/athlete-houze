"use client";

import {
  SCHOOL_COMPARISON_MAX,
  sanitizeComparisonSelectionIds,
} from "./school-comparison";
import type { RecruitingTarget } from "./types";

type ComparisonTargetIdentity = Pick<RecruitingTarget, "id">;

const COMPARISON_STORAGE_PREFIX =
  "athlete-houze-recruiting-board-school-comparison:";
const COMPARISON_SYNC_EVENT =
  "athlete-houze-recruiting-board-school-comparison-sync";
const EMPTY_COMPARISON_SELECTION: string[] = [];

/**
 * useSyncExternalStore getSnapshot must return a cached reference when the
 * underlying selection has not changed. Re-running sanitize on every read
 * allocates a new array and triggers React #185 on completed board mounts.
 */
let comparisonSnapshotCache: {
  sessionId: string;
  selectionSignature: string;
  targetsSignature: string;
  snapshot: string[];
} | null = null;

function storageKey(sessionId: string): string {
  return `${COMPARISON_STORAGE_PREFIX}${sessionId}`;
}

function selectionSignature(ids: string[]): string {
  return ids.join("\0");
}

function targetsSignature(safeTargets: readonly ComparisonTargetIdentity[]): string {
  return safeTargets.map((t) => t.id).join("\0");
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
  comparisonSnapshotCache = null;
  notifyComparisonChange(sessionId);
}

/**
 * Referentially stable snapshot for CompareTopSchools useSyncExternalStore.
 */
export function getComparisonSelectionSnapshot(
  sessionId: string,
  safeTargets: readonly ComparisonTargetIdentity[],
): string[] {
  const validated = sanitizeComparisonSelectionIds(
    readComparisonSelectionIds(sessionId),
    safeTargets,
  );
  const selSig = selectionSignature(validated);
  const tgtSig = targetsSignature(safeTargets);
  if (
    comparisonSnapshotCache?.sessionId === sessionId &&
    comparisonSnapshotCache.selectionSignature === selSig &&
    comparisonSnapshotCache.targetsSignature === tgtSig
  ) {
    return comparisonSnapshotCache.snapshot;
  }
  const snapshot = validated.length === 0 ? EMPTY_COMPARISON_SELECTION : validated;
  comparisonSnapshotCache = {
    sessionId,
    selectionSignature: selSig,
    targetsSignature: tgtSig,
    snapshot,
  };
  return snapshot;
}

export function getValidatedComparisonSelection(
  sessionId: string,
  safeTargets: readonly ComparisonTargetIdentity[],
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
  safeTargets: readonly ComparisonTargetIdentity[],
): string[] {
  const validated = sanitizeComparisonSelectionIds(ids, safeTargets);
  writeComparisonSelectionIds(sessionId, validated);
  return validated;
}

export function getComparisonSelectionServerSnapshot(): string[] {
  return EMPTY_COMPARISON_SELECTION;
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
