import { isApprovedAthleteHouzeOrigin } from "@/lib/http/approved-origins";

/**
 * Credentialed fetch for the server athlete-context gateway.
 * Cross-origin callers must send cookies (credentials: include) and, when
 * using a bearer session, an Authorization header. Origins are allowlisted
 * on the API — never rely on localStorage for the active athlete id.
 */
export type FetchActiveAthleteContextInput = {
  correlationId?: string;
  authorization?: string | null;
};

function athleteContextUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_ORIGIN?.trim();
  if (!raw) return "/api/athlete-context";
  try {
    const origin = new URL(raw).origin;
    if (!isApprovedAthleteHouzeOrigin(origin)) return "/api/athlete-context";
    return `${origin}/api/athlete-context`;
  } catch {
    return "/api/athlete-context";
  }
}

export async function fetchActiveAthleteContext(
  input: FetchActiveAthleteContextInput = {},
): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (input.correlationId) headers["x-correlation-id"] = input.correlationId;
  const authorization = input.authorization?.trim();
  if (authorization) {
    headers.Authorization = authorization.startsWith("Bearer ")
      ? authorization
      : `Bearer ${authorization}`;
  }
  return fetch(athleteContextUrl(), {
    method: "GET",
    credentials: "include",
    cache: "no-store",
    headers,
  });
}
