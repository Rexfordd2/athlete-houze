import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";
import type { FitMapSafeEvent } from "./events";

export function recordFitMapSafeEventClient(
  sessionId: string | null | undefined,
  event: FitMapSafeEvent,
): void {
  if (!sessionId) return;
  void authorizedRecruitingBoardFetch(
    `/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap/events`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event }),
    },
  ).catch(() => undefined);
}
