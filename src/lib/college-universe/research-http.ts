import "server-only";

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  ownershipErrorResponse,
  requireApiAthleteRead,
  requireApiAthleteWrite,
} from "@/lib/auth/api-guards";
import { EXPECTED_ATHLETE_CHANGED_MESSAGE } from "@/lib/auth/expected-athlete";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import { researchAccessDecision } from "./research-scope";

export function researchAthleteRequiredResponse(): NextResponse {
  return NextResponse.json(
    { error: "athleteId required", code: "ATHLETE_REQUIRED" },
    { status: 400 },
  );
}

export function researchStaleAthleteResponse(): NextResponse {
  return NextResponse.json(
    { error: EXPECTED_ATHLETE_CHANGED_MESSAGE, code: "STALE_ATHLETE" },
    { status: 409 },
  );
}

export async function authorizeResearchAthlete(input: {
  athleteId: string | undefined;
  mode: "read" | "write";
}): Promise<{ athleteId: string; ownerSubject: string } | NextResponse> {
  const requested = input.athleteId?.trim() ?? "";
  if (!requested) return researchAthleteRequiredResponse();
  const access =
    input.mode === "write"
      ? await requireApiAthleteWrite(requested, "recruiting_board")
      : await requireApiAthleteRead(requested, "recruiting_board");
  const decision = researchAccessDecision({
    athleteId: requested,
    activeAthleteId: access.user.activeAthleteId,
  });
  if (!decision.ok) {
    return decision.code === "ATHLETE_REQUIRED"
      ? researchAthleteRequiredResponse()
      : researchStaleAthleteResponse();
  }
  return {
    athleteId: decision.athleteId,
    ownerSubject: access.user.clerkSubject ?? access.user.id,
  };
}

export function isIdempotentWriteConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String(error.code) : "";
  if (code === "23505") return true;
  const message = error instanceof Error ? error.message : "";
  return /duplicate key|unique constraint|23505/i.test(message);
}

export function isResearchAuthorization(value: {
  athleteId: string;
  ownerSubject: string;
} | NextResponse): value is { athleteId: string; ownerSubject: string } {
  return !(value instanceof NextResponse);
}

export function researchRouteError(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Check the request and try again." },
      { status: 400 },
    );
  }
  if (isSchemaNotReadyError(error)) {
    return NextResponse.json(
      { error: "Service unavailable", code: "SCHEMA_NOT_READY" },
      { status: 503 },
    );
  }
  return ownershipErrorResponse(
    error instanceof AuthenticationRequiredError ? error : error,
  );
}
