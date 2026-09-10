import "server-only";

import { NextResponse } from "next/server";
import {
  OwnershipAuthorizationError,
  getOwnershipStore,
  requireAthleteReadAccess,
  requireAthleteWriteAccess,
  requireAuthenticatedOperator,
} from "@/lib/auth";
import { ClaimValidationError } from "./anonymous-claims";
import { authorizeRecruitingBoardSession } from "./authorize-board-session";
import {
  AuthenticationRequiredError,
  AuthRuntimeError,
  unauthorizedJsonResponse,
} from "@/lib/auth/identity";
import {
  AccountDisabledError,
  InternalUserProvisioningError,
} from "@/lib/auth/internal-user";
import { AthleteGatewayError } from "./active-athlete-context";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import { applyPrivateApiResponseHeaders } from "@/lib/http/private-no-store";
import { readOrCreateCorrelationId } from "@/lib/http/correlation-id";

function withPrivateHeaders(
  response: NextResponse,
  request?: Request,
  correlationId?: string,
): NextResponse {
  applyPrivateApiResponseHeaders(response.headers, request, correlationId);
  return response;
}

/** Existence-hiding denial for private APIs. */
export function notFoundJsonResponse(request?: Request): NextResponse {
  const correlationId = readOrCreateCorrelationId(request?.headers);
  return withPrivateHeaders(
    NextResponse.json({ error: "Not found" }, { status: 404 }),
    request,
    correlationId,
  );
}

/** Required migrations are missing — retryable, and never accompanied by data. */
export function schemaNotReadyJsonResponse(request?: Request): NextResponse {
  const correlationId = readOrCreateCorrelationId(request?.headers);
  return withPrivateHeaders(
    NextResponse.json(
      { error: "Service unavailable", code: "SCHEMA_NOT_READY", correlationId },
      { status: 503, headers: { "Retry-After": "60" } },
    ),
    request,
    correlationId,
  );
}

export function serverErrorJsonResponse(
  request?: Request,
  correlationId?: string,
): NextResponse {
  const id = correlationId ?? readOrCreateCorrelationId(request?.headers);
  return withPrivateHeaders(
    NextResponse.json(
      { error: "Service unavailable", code: "SERVER_ERROR", correlationId: id },
      { status: 503, headers: { "Retry-After": "15" } },
    ),
    request,
    id,
  );
}

export function ownershipErrorResponse(err: unknown, request?: Request): NextResponse {
  const correlationId = readOrCreateCorrelationId(request?.headers);
  if (
    err instanceof AuthenticationRequiredError ||
    (err instanceof Error && err.name === "AuthenticationRequiredError")
  ) {
    const response = unauthorizedJsonResponse();
    applyPrivateApiResponseHeaders(response.headers, request, correlationId);
    return response;
  }
  if (isSchemaNotReadyError(err)) {
    return schemaNotReadyJsonResponse(request);
  }
  if (
    err instanceof AuthRuntimeError ||
    err instanceof InternalUserProvisioningError ||
    (err instanceof Error &&
      (err.name === "AuthRuntimeError" ||
        err.name === "InternalUserProvisioningError"))
  ) {
    return serverErrorJsonResponse(request, correlationId);
  }
  if (err instanceof AthleteGatewayError) {
    return serverErrorJsonResponse(request, err.correlationId);
  }
  if (
    err instanceof AccountDisabledError ||
    err instanceof OwnershipAuthorizationError ||
    err instanceof ClaimValidationError ||
    (err instanceof Error &&
      (err.name === "AccountDisabledError" ||
        err.name === "OwnershipAuthorizationError" ||
        err.name === "ClaimValidationError"))
  ) {
    return notFoundJsonResponse(request);
  }
  return serverErrorJsonResponse(request, correlationId);
}

export async function requireApiOwnedSession(
  sessionId: string,
  mode: "read" | "write" = "read",
  request?: Request,
) {
  return authorizeRecruitingBoardSession(sessionId, mode, request);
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

/** Operator/founder APIs — Clerk identity plus the existing operator soft gate. */
export async function requireApiOperator(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const headerToken =
    request.headers.get("x-operator-token") ??
    request.headers.get("x-athlete-houze-operator-token");
  return requireAuthenticatedOperator(getOwnershipStore(), {
    token,
    headerToken,
  });
}
