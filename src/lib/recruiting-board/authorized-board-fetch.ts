import {
  RECRUITING_BOARD_CLAIM_HEADER,
} from "@/lib/auth/claim-header";
import { readClaimTokenForSession } from "@/lib/auth/claim-token-client";
import { isRecruitingSessionIdFormat } from "./session-id";

const BOARD_API_SESSION_RE =
  /\/api\/recruiting-board\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i;

export { RECRUITING_BOARD_CLAIM_HEADER };

export function extractRecruitingBoardSessionIdFromUrl(
  input: string,
): string | null {
  const match = BOARD_API_SESSION_RE.exec(input);
  const fromPath = match?.[1]?.toLowerCase() ?? null;
  if (fromPath && isRecruitingSessionIdFormat(fromPath)) return fromPath;
  try {
    const url = new URL(input, "https://athletehouze.local");
    const fromQuery = url.searchParams.get("sessionId")?.toLowerCase() ?? "";
    return isRecruitingSessionIdFormat(fromQuery) ? fromQuery : null;
  } catch {
    return null;
  }
}

/**
 * Central Recruiting Board fetch. Attaches the session claim header when a
 * token exists in sessionStorage. Never puts the token in the URL.
 */
export function authorizedRecruitingBoardFetch(
  input: string,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  const sessionId = extractRecruitingBoardSessionIdFromUrl(input);
  if (sessionId) {
    const claimToken = readClaimTokenForSession(sessionId);
    if (claimToken && !headers.has(RECRUITING_BOARD_CLAIM_HEADER)) {
      headers.set(RECRUITING_BOARD_CLAIM_HEADER, claimToken);
    }
  }
  return fetch(input, { ...init, headers });
}
