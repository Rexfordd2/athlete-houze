/**
 * Canonical Recruiting Board claim credential header.
 * Possession is validated server-side against the stored hash. Never log the value.
 */
export const RECRUITING_BOARD_CLAIM_HEADER = "x-athlete-houze-claim-token";

export function readRecruitingBoardClaimHeader(
  request: Request,
): string | null {
  const raw = request.headers.get(RECRUITING_BOARD_CLAIM_HEADER)?.trim() ?? "";
  if (raw.length < 16 || raw.length > 256) return null;
  return raw;
}
