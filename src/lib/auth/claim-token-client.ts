import { RECRUITING_BOARD_CLAIM_HEADER } from "./claim-header";

/**
 * Client-only claim token cache (sessionStorage).
 * Possession of the token is not authorization — the server validates hash + auth.
 */
export { RECRUITING_BOARD_CLAIM_HEADER };

const CLAIM_TOKEN_KEY_PREFIX = "athlete-houze-claim-token:";

export function writeClaimTokenForSession(
  sessionId: string,
  claimToken: string,
): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      `${CLAIM_TOKEN_KEY_PREFIX}${sessionId}`,
      claimToken,
    );
  } catch {
    // ignore quota / private mode
  }
}

export function readClaimTokenForSession(sessionId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(`${CLAIM_TOKEN_KEY_PREFIX}${sessionId}`);
  } catch {
    return null;
  }
}

export function clearClaimTokenForSession(sessionId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(`${CLAIM_TOKEN_KEY_PREFIX}${sessionId}`);
  } catch {
    // ignore
  }
}
