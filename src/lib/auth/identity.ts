import "server-only";

import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { applyPrivateNoStoreHeaders } from "@/lib/http/private-no-store";

/**
 * Server-only authenticated identity for the Clerk foundation phase.
 * Subject (Clerk user id) must never be returned to public clients.
 * No database user, ownership, or athlete binding yet.
 */
export type AuthenticatedIdentity = {
  authenticated: true;
  /** Clerk provider subject — server-side only; do not serialize to clients. */
  subject: string;
};

export type UnauthenticatedIdentity = {
  authenticated: false;
};

export type OptionalAuthenticatedIdentity =
  | AuthenticatedIdentity
  | UnauthenticatedIdentity;

export class AuthenticationRequiredError extends Error {
  readonly status = 401 as const;

  constructor(message = "Authentication required") {
    super(message);
    this.name = "AuthenticationRequiredError";
  }
}

/**
 * Read identity exclusively from Clerk session auth.
 * Request body, query string, and localStorage are never trusted.
 *
 * `auth()` throws when Clerk has no publishable/secret key or when
 * `clerkMiddleware()` did not run for the request. A deployment in that state
 * cannot produce a valid session, so it resolves to unauthenticated rather than
 * propagating and turning every private surface into a 500. Callers keep
 * redirecting to sign-in / returning 401, which stays fail-closed: no athlete
 * data is reachable without an authenticated identity.
 */
export async function getOptionalAuthenticatedIdentity(): Promise<OptionalAuthenticatedIdentity> {
  let session: Awaited<ReturnType<typeof auth>>;
  try {
    session = await auth();
  } catch (error) {
    console.error(
      "[auth] Clerk session lookup unavailable — treating request as unauthenticated",
      error instanceof Error ? error.name : "error",
    );
    return { authenticated: false };
  }

  const subject = session.userId?.trim();
  if (!subject) {
    return { authenticated: false };
  }
  return { authenticated: true, subject };
}

export async function getAuthenticatedIdentity(): Promise<AuthenticatedIdentity | null> {
  const identity = await getOptionalAuthenticatedIdentity();
  return identity.authenticated ? identity : null;
}

export async function requireAuthenticatedIdentity(): Promise<AuthenticatedIdentity> {
  const identity = await getOptionalAuthenticatedIdentity();
  if (!identity.authenticated) {
    throw new AuthenticationRequiredError();
  }
  return identity;
}

/** Generic fail-closed 401 for protected APIs — no provider details. */
export function unauthorizedJsonResponse(): NextResponse {
  const response = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  applyPrivateNoStoreHeaders(response.headers);
  return response;
}

/** Public canary payload — never include subject, email, or tokens. */
export function authenticatedCanaryPayload(): { authenticated: true } {
  return { authenticated: true };
}
