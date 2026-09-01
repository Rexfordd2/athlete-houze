import type { FitMapSafeEvent } from "./events";

export function recordFitMapSafeEventClient(
  sessionId: string | null | undefined,
  event: FitMapSafeEvent,
): void {
  if (!sessionId) return;
  void fetch(`/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event }),
  }).catch(() => undefined);
}
