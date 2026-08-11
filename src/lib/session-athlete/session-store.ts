/**
 * In-memory session athlete store.
 *
 * Survives client-side navigations within the same JS runtime.
 * Refreshing or closing the tab clears it (module state resets).
 *
 * Forbidden persistence targets — never write here:
 * PostgreSQL, D1, KV, Durable Objects, cookies, localStorage,
 * sessionStorage, analytics payloads, application logs.
 */

import { buildEmptySnapshot, buildSessionSnapshot } from "./build-snapshot";
import type {
  SessionAthleteSnapshot,
  SessionAthleteState,
  SessionAuthorizedIntake,
} from "./types";
import type { PublicPreviewResult } from "@/lib/recruiting-board/public-preview-match";

type Listener = () => void;

let state: SessionAthleteState = { snapshot: buildEmptySnapshot() };
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener();
}

export function getSessionAthleteState(): SessionAthleteState {
  return state;
}

export function getSessionSnapshot(): SessionAthleteSnapshot {
  return state.snapshot;
}

export function subscribeSessionAthlete(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Commit authorized intake and recalculate every dependent surface.
 * Produces a new immutable snapshot.
 */
export function commitSessionIntake(
  rawIntake: Partial<SessionAuthorizedIntake> & Record<string, unknown>,
  options?: {
    calculatedAt?: string;
    matching?: PublicPreviewResult;
  },
): SessionAthleteSnapshot {
  const snapshot = buildSessionSnapshot(rawIntake, options);
  state = { snapshot };
  emit();
  return snapshot;
}

/** Clear the session (reset experience). */
export function clearSessionAthlete(): SessionAthleteSnapshot {
  state = { snapshot: buildEmptySnapshot() };
  emit();
  return state.snapshot;
}

/** Test helper — replace state without persistence. */
export function __resetSessionAthleteForTests(): void {
  state = { snapshot: buildEmptySnapshot() };
  listeners.clear();
}

/**
 * Assert helpers used by tests — prove we never touch browser storage APIs
 * from this module. The source itself must not reference them.
 */
export const SESSION_STORE_PERSISTENCE_POLICY = {
  allowsLocalStorage: false,
  allowsSessionStorage: false,
  allowsCookies: false,
  allowsPrivateApis: false,
  refreshClearsSession: true,
} as const;
