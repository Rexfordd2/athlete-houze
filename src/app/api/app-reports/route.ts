import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { db } from "@/db/client";
import {
  authenticateAppReportRequest,
  checkOriginAllowed,
  APP_REPORT_MAX_BYTES,
  ingestAppReport,
  checkRateLimit,
  listAcceptedReportsForQuery,
  publicErrorMessage,
  writeAppReportAudit,
  recordIntelligenceMetric,
  assertSourceScopeMatchesPayload,
} from "@/lib/intelligence-spine";
import {
  ownershipErrorResponse,
  requireApiAthleteRead,
} from "@/lib/auth/api-guards";

export const dynamic = "force-dynamic";

function clientKey(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

/**
 * POST /api/app-reports — server-to-server ingestion (Bearer or HMAC).
 * Not a Clerk session route.
 */
export async function POST(request: Request) {
  const requestId = randomUUID();

  const originCheck = checkOriginAllowed(request.headers.get("origin"));
  if (!originCheck.ok) {
    await writeAppReportAudit(db, {
      outcome: "rejected",
      errorCode: originCheck.errorCode,
      requestId,
    });
    return NextResponse.json(
      { error: publicErrorMessage(originCheck.errorCode), code: originCheck.errorCode },
      { status: 403 },
    );
  }

  const rate = checkRateLimit({ key: `app-report:${clientKey(request)}` });
  if (!rate.ok) {
    await writeAppReportAudit(db, {
      outcome: "rejected",
      errorCode: "RATE_LIMITED",
      requestId,
    });
    return NextResponse.json(
      { error: publicErrorMessage("RATE_LIMITED"), code: "RATE_LIMITED" },
      {
        status: 429,
        headers: { "Retry-After": String(Math.ceil(rate.retryAfterMs / 1000)) },
      },
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > APP_REPORT_MAX_BYTES) {
    return NextResponse.json(
      {
        error: publicErrorMessage("PAYLOAD_TOO_LARGE"),
        code: "PAYLOAD_TOO_LARGE",
      },
      { status: 413 },
    );
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > APP_REPORT_MAX_BYTES) {
    return NextResponse.json(
      {
        error: publicErrorMessage("PAYLOAD_TOO_LARGE"),
        code: "PAYLOAD_TOO_LARGE",
      },
      { status: 413 },
    );
  }

  const auth = authenticateAppReportRequest({
    authorizationHeader: request.headers.get("authorization"),
    signatureHeader: request.headers.get("x-ah-signature"),
    timestampHeader: request.headers.get("x-ah-timestamp"),
    sourceHeader: request.headers.get("x-ah-source"),
    rawBody,
  });
  if (!auth.ok) {
    recordIntelligenceMetric("ingest_auth_failures");
    await writeAppReportAudit(db, {
      outcome: "rejected",
      errorCode: auth.errorCode,
      requestId,
    });
    // Always 401 for a caller that failed authentication, including when the
    // server has no ingest secret configured. A 503 there would both disclose
    // deployment state to an unauthenticated caller and invite sender retries
    // against a deliberate kill switch. The precise code stays in the audit row.
    return NextResponse.json(
      { error: publicErrorMessage(auth.errorCode), code: auth.errorCode },
      { status: 401 },
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    await writeAppReportAudit(db, {
      outcome: "rejected",
      errorCode: "VALIDATION_FAILED",
      detail: "invalid_json",
      requestId,
    });
    return NextResponse.json(
      { error: publicErrorMessage("VALIDATION_FAILED"), code: "VALIDATION_FAILED" },
      { status: 400 },
    );
  }

  const payloadSourceApp =
    parsedJson &&
    typeof parsedJson === "object" &&
    "sourceApp" in parsedJson &&
    typeof (parsedJson as { sourceApp?: unknown }).sourceApp === "string"
      ? (parsedJson as { sourceApp: string }).sourceApp
      : parsedJson &&
          typeof parsedJson === "object" &&
          "sourceSystem" in parsedJson &&
          typeof (parsedJson as { sourceSystem?: unknown }).sourceSystem === "string"
        ? (parsedJson as { sourceSystem: string }).sourceSystem
        : "";
  const scope = assertSourceScopeMatchesPayload({
    sourceScope: auth.sourceScope,
    payloadSourceApp,
  });
  if (!scope.ok) {
    recordIntelligenceMetric("ingest_auth_failures");
    await writeAppReportAudit(db, {
      outcome: "rejected",
      errorCode: scope.errorCode,
      requestId,
    });
    return NextResponse.json(
      { error: publicErrorMessage(scope.errorCode), code: scope.errorCode },
      { status: 401 },
    );
  }

  try {
    const result = await ingestAppReport(db, {
      rawBody,
      parsedJson,
      requestId,
    });

    if (result.status === "rejected") {
      return NextResponse.json(
        {
          error: publicErrorMessage(result.errorCode),
          code: result.errorCode,
          details: result.errors?.slice(0, 8),
        },
        { status: 400 },
      );
    }

    const statusCode = result.duplicate
      ? 200
      : result.status === "accepted"
        ? 201
        : 202;

    return NextResponse.json(
      {
        status: result.status,
        reportId: result.reportId,
        eventId: result.eventId,
        athleteId: result.athleteId,
        identityStatus: result.identityStatus,
        duplicate: result.duplicate,
        authMode: auth.mode,
        requestId,
      },
      { status: statusCode },
    );
  } catch (error) {
    console.error("[app-reports] ingest failed", requestId, error instanceof Error ? error.name : "error");
    return NextResponse.json(
      { error: "Ingestion failed", code: "INGEST_FAILED", requestId },
      { status: 500 },
    );
  }
}

/**
 * GET /api/app-reports?athleteId=... — authenticated athlete/support read.
 */
export async function GET(request: Request) {
  const athleteId = new URL(request.url).searchParams.get("athleteId");
  if (!athleteId) {
    return NextResponse.json({ error: "athleteId required" }, { status: 400 });
  }

  try {
    await requireApiAthleteRead(athleteId, "journey");
    const rows = await listAcceptedReportsForQuery(db, athleteId);
    return NextResponse.json({ athleteId, reports: rows });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "OwnershipAuthorizationError" ||
        error.name === "AuthenticationRequiredError" ||
        error.name === "AuthRuntimeError" ||
        error.name === "InternalUserProvisioningError" ||
        error.name === "AccountDisabledError" ||
        error.name === "ClaimValidationError")
    ) {
      return ownershipErrorResponse(error);
    }
    return NextResponse.json({ error: "Failed to load reports" }, { status: 500 });
  }
}
