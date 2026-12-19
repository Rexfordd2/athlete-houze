import { NextResponse } from "next/server";
import { ownershipErrorResponse, schemaNotReadyJsonResponse } from "@/lib/auth/api-guards";
import { isMissingSchemaError } from "@/lib/db/schema-readiness";
import { ExternalConnectError } from "./store";

/** Shared error mapping for the outside-app routes. Never echoes tokens or provider bodies. */
export function externalErrorResponse(error: unknown, request: Request): NextResponse {
  if (error instanceof ExternalConnectError) {
    const status =
      error.code === "unknown_provider"
        ? 404
        : error.code === "not_configured"
          ? 503
          : error.code === "not_eligible"
            ? 403
            : error.code === "not_connected"
              ? 409
              : 400;
    return NextResponse.json(
      { error: error.message, code: error.code, reason: error.detail ?? null },
      { status },
    );
  }
  // Migration 0043 not applied yet: answer 503, not a bare 500.
  if (isMissingSchemaError(error)) return schemaNotReadyJsonResponse(request);
  return ownershipErrorResponse(error, request);
}

export const CONNECTED_APPS_PATH = "/dashboard/connected-apps";
