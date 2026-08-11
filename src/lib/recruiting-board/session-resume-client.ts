"use client";

import type { SessionResumeSummary } from "@/lib/recruiting-board/types";

export const RECRUITING_BOARD_SESSION_STORAGE_KEY = "athlete-houze-recruiting-board-session";

const STORED_SESSION_SYNC_EVENT = "athlete-houze-recruiting-board-session-sync";

function notifyStoredSessionChange(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(STORED_SESSION_SYNC_EVENT));
}

export function readStoredRecruitingSessionId(): string | null {
  if (typeof window === "undefined") return null;
  const value = window.localStorage.getItem(RECRUITING_BOARD_SESSION_STORAGE_KEY);
  return value?.trim() || null;
}

export function getStoredRecruitingSessionServerSnapshot(): string | null {
  return null;
}

export function subscribeToStoredRecruitingSession(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleChange = () => onStoreChange();
  window.addEventListener("storage", handleChange);
  window.addEventListener(STORED_SESSION_SYNC_EVENT, handleChange);
  return () => {
    window.removeEventListener("storage", handleChange);
    window.removeEventListener(STORED_SESSION_SYNC_EVENT, handleChange);
  };
}

export function writeStoredRecruitingSessionId(sessionId: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(RECRUITING_BOARD_SESSION_STORAGE_KEY, sessionId);
  notifyStoredSessionChange();
}

export function clearStoredRecruitingSessionId(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(RECRUITING_BOARD_SESSION_STORAGE_KEY);
  notifyStoredSessionChange();
}

export function getContinueBoardHref(summary: SessionResumeSummary): string {
  if (summary.status === "completed" || summary.status === "completed_empty") {
    return summary.boardHref;
  }
  return summary.buildHref;
}

export type { SessionResumeSummary };
