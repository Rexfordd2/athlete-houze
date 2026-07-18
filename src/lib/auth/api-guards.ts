import "server-only";

import { NextResponse } from "next/server";
import {
  OwnershipAuthorizationError,
  requireOwnedSessionAccess,
  getOwnershipStore,
  requireAthleteReadAccess,
  requireAthleteWriteAccess,
} from "@/lib/auth";
import { AuthenticationRequiredError, unauthorizedJsonResponse } from "@/lib/auth/identity";
import { AccountDisabledError } from "@/lib/auth/internal-user";

/** Existence-hiding denial for private APIs. */
export function notFoundJsonResponse(): NextResponse {
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

export function ownershipErrorResponse(err: unknown): NextResponse {
  if (
    err instanceof AuthenticationRequiredError ||
    (err instanceof Error && err.name === "AuthenticationRequiredError")
  ) {
    return unauthorizedJsonResponse();
  }
  if (
    err instanceof AccountDisabledError ||
    err instanceof OwnershipAuthorizationError ||
    (err instanceof Error &&
      (err.name === "AccountDisabledError" ||
        err.name === "OwnershipAuthorizationError"))
  ) {
    return notFoundJsonResponse();
  }
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function requireApiOwnedSession(
  sessionId: string,
  mode: "read" | "write" = "read",
) {
  return requireOwnedSessionAccess(getOwnershipStore(), sessionId, mode);
}

export async function requireApiAthleteRead(
  athleteId: string,
  resource = "recruiting_board",
) {
  return requireAthleteReadAccess(getOwnershipStore(), athleteId, resource);
}

export async function requireApiAthleteWrite(
  athleteId: string,
  resource = "recruiting_board",
) {
  return requireAthleteWriteAccess(getOwnershipStore(), athleteId, resource);
}
