import { NextResponse } from "next/server";
import {
  resolveActiveAthleteContext,
  toPublicAthleteContext,
} from "@/lib/auth/active-athlete-context";
import { applyPrivateApiResponseHeaders } from "@/lib/http/private-no-store";
import { readOrCreateCorrelationId } from "@/lib/http/correlation-id";
import { isApprovedAthleteHouzeOrigin } from "@/lib/http/approved-origins";

export const dynamic = "force-dynamic";

function respond(body: unknown, status: number, request: Request, correlationId: string) {
  const response = NextResponse.json(body, { status });
  applyPrivateApiResponseHeaders(response.headers, request, correlationId);
  return response;
}

export async function OPTIONS(request: Request) {
  const correlationId = readOrCreateCorrelationId(request.headers);
  const origin = request.headers.get("origin");
  if (origin && !isApprovedAthleteHouzeOrigin(origin)) {
    return respond({ error: "Not found" }, 404, request, correlationId);
  }
  const response = new NextResponse(null, { status: 204 });
  applyPrivateApiResponseHeaders(response.headers, request, correlationId);
  return response;
}

/**
 * GET /api/athlete-context
 * Clerk cookie or Authorization session. Never caches. Never logs PII.
 */
export async function GET(request: Request) {
  const correlationId = readOrCreateCorrelationId(request.headers);
  const context = await resolveActiveAthleteContext({
    correlationId,
    headers: request.headers,
  });
  const payload = toPublicAthleteContext(context);
  const status =
    context.status === "SIGNED_OUT"
      ? 401
      : context.status === "SERVER_ERROR"
        ? 503
        : context.status === "FORBIDDEN"
          ? 404
          : 200;
  return respond(payload, status, request, correlationId);
}
