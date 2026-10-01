/**
 * Stable Message Studio URLs. Session and optional school target only —
 * never a token, athlete id, or `new=1`.
 */

export const MESSAGE_STUDIO_PATH = "/dashboard/recruiting-board/drafts";

export function studioDraftsHref(input: {
  sessionId?: string | null;
  targetId?: string | null;
}): string {
  const params = new URLSearchParams();
  const session = input.sessionId?.trim();
  const target = input.targetId?.trim();
  if (session) params.set("session", session);
  if (target) params.set("target", target);
  const qs = params.toString();
  return qs ? `${MESSAGE_STUDIO_PATH}?${qs}` : MESSAGE_STUDIO_PATH;
}
