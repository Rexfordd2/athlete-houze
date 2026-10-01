/**
 * Pure Message Studio resume rules. Zero, one, and many authorized sessions
 * are distinct answers. Callers never pick an arbitrary first session of many,
 * and never resume a session the viewer does not own.
 */

export type StudioResumeDecision =
  | { kind: "unauthorized" }
  | { kind: "direct"; sessionId: string }
  | { kind: "single"; sessionId: string }
  | { kind: "choose"; sessionIds: readonly string[] }
  | { kind: "empty" };

export function decideStudioResume(input: {
  requestedSessionId?: string | null;
  authorizedSessionIds: readonly string[];
}): StudioResumeDecision {
  const requested = input.requestedSessionId?.trim() || "";
  const authorized = [...new Set(input.authorizedSessionIds.filter(Boolean))];

  if (requested) {
    if (!authorized.includes(requested)) {
      return { kind: "unauthorized" };
    }
    return { kind: "direct", sessionId: requested };
  }

  if (authorized.length === 0) return { kind: "empty" };
  if (authorized.length === 1) {
    return { kind: "single", sessionId: authorized[0]! };
  }
  return { kind: "choose", sessionIds: authorized };
}
