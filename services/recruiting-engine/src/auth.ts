import type { IncomingMessage } from "node:http";

export function extractBearerToken(
  authorizationHeader: string | undefined,
): string | null {
  if (!authorizationHeader?.startsWith("Bearer ")) {
    return null;
  }
  const token = authorizationHeader.slice("Bearer ".length).trim();
  return token || null;
}

export function isAuthorizedRequest(
  request: IncomingMessage,
  expectedToken: string,
): boolean {
  const token = extractBearerToken(request.headers.authorization);
  return token !== null && token === expectedToken;
}
