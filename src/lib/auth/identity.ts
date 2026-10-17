import "server-only";

import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { applyPrivateNoStoreHeaders } from "@/lib/http/private-no-store";
import { assertP3SyntheticWriteSubjectAllowed } from "@/lib/deployment/p3-synthetic-write-guard";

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

/** Clerk auth() threw — configuration/runtime, not a missing session. */
export class AuthRuntimeError extends Error {
  readonly status = 503 as const;

  constructor(message = "Authentication runtime unavailable") {
    super(message);
    this.name = "AuthRuntimeError";
  }
}

export type IdentityResolution =
  | { kind: "authenticated"; subject: string }
  | { kind: "signed_out" }
  | { kind: "auth_runtime" };

/**
 * Distinguish a missing session from an auth() runtime failure.
 * Never logs subject, cookies, or tokens.
 */
export async function resolveAuthenticatedIdentity(): Promise<IdentityResolution> {
  let session: Awaited<ReturnType<typeof auth>>;
  try {
    session = await auth();
  } catch (error) {
    console.error(
      "[auth] Clerk session lookup unavailable — auth runtime failure",
      error instanceof Error ? error.name : "error",
    );
    return { kind: "auth_runtime" };
  }

  const subject = session.userId?.trim();
  if (!subject) {
    return { kind: "signed_out" };
  }
  return { kind: "authenticated", subject };
}

/**
 * Read identity exclusively from Clerk session auth.
 * Request body, query string, and localStorage are never trusted.
 *
 * `auth()` throws when Clerk has no publishable/secret key or when
 * `clerkMiddleware()` did not run for the request. The public canary maps
 * that to unauthenticated (fail-closed, no subject). Protected athlete
 * surfaces use `requireAuthenticatedIdentity()`, which distinguishes a
 * missing session (401) from an auth runtime failure (503).
 */
export async function getOptionalAuthenticatedIdentity(): Promise<OptionalAuthenticatedIdentity> {
  const resolved = await resolveAuthenticatedIdentity();
  if (resolved.kind === "authenticated") {
    return { authenticated: true, subject: resolved.subject };
  }
  // Canary stays fail-closed: runtime failure is not a valid session.
  return { authenticated: false };
}

export async function getAuthenticatedIdentity(): Promise<AuthenticatedIdentity | null> {
  const identity = await getOptionalAuthenticatedIdentity();
  return identity.authenticated ? identity : null;
}

export async function requireAuthenticatedIdentity(): Promise<AuthenticatedIdentity> {
  const resolved = await resolveAuthenticatedIdentity();
  if (resolved.kind === "auth_runtime") {
    throw new AuthRuntimeError();
  }
  if (resolved.kind === "signed_out") {
    throw new AuthenticationRequiredError();
  }
  assertP3SyntheticWriteSubjectAllowed(resolved.subject);
  return { authenticated: true, subject: resolved.subject };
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
