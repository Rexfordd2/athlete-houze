import "server-only";

import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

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
 */
export async function getOptionalAuthenticatedIdentity(): Promise<OptionalAuthenticatedIdentity> {
  const session = await auth();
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
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

/** Public canary payload — never include subject, email, or tokens. */
export function authenticatedCanaryPayload(): { authenticated: true } {
  return { authenticated: true };
}
