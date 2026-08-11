import "server-only";

import { NextResponse } from "next/server";
import { redactErrorForClient } from "@/lib/dev/mvp-guards";
import { isInvalidUuidDatabaseError } from "./session-id";
import { RecruitingBoardStorageConfigError } from "./session-store-mode";

/** Returns a 503 response when durable session storage is misconfigured. */
export function tryRecruitingBoardStoreErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof RecruitingBoardStorageConfigError) {
    return NextResponse.json({ error: error.message }, { status: 503 });
  }
  return null;
}

/** Map storage config failures to a safe 503; otherwise redact as a 500. */
export function recruitingBoardStoreErrorResponse(
  error: unknown,
  fallback: string,
): NextResponse {
  const configResponse = tryRecruitingBoardStoreErrorResponse(error);
  if (configResponse) return configResponse;

  if (isInvalidUuidDatabaseError(error)) {
    return NextResponse.json(
      { error: "Invalid session", code: "invalid_session" },
      { status: 400 },
    );
  }

  const raw = error instanceof Error ? error.message : String(error);
  // Never return SQL / Drizzle query text on recruiting-board routes (even in local).
  if (/failed query:|insert into|update |delete from|select /i.test(raw)) {
    console.error("[recruiting-board] storage write failed", raw.slice(0, 500));
    return NextResponse.json({ error: fallback }, { status: 500 });
  }

  if (/timed out after/i.test(raw)) {
    return NextResponse.json(
      {
        error:
          "Recruiting storage is taking too long right now. Try again in a moment — we never invent schools.",
        code: "temporarily_unavailable",
      },
      { status: 503 },
    );
  }

  return NextResponse.json(
    { error: redactErrorForClient(error, fallback) },
    { status: 500 },
  );
}
