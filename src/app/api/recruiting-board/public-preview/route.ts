import { NextResponse } from "next/server";
import { z } from "zod";
import { recruitingIntakeSchema } from "@/lib/recruiting-board/intake-schema";
import { buildPublicPreview } from "@/lib/recruiting-board/public-preview-match";
import {
  checkRateLimit,
  clientKeyFromRequest,
} from "@/lib/security/rate-limit";

/**
 * Session-only public preview.
 *
 * Deterministic match against the re-checked public college registry. Writes
 * nothing: no session row, no claim token, no database, no ownership record, no
 * outreach. The response is derived purely from the request body, so it cannot
 * become a private-saving path.
 */
export async function POST(request: Request) {
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;
  const limited = checkRateLimit(
    clientKeyFromRequest({ ip, route: "recruiting-public-preview" }),
    { limit: 30, windowMs: 60_000 },
  );
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: { "Retry-After": String(Math.ceil(limited.retryAfterMs / 1000)) },
      },
    );
  }

  let body: z.infer<typeof recruitingIntakeSchema>;
  try {
    body = recruitingIntakeSchema.parse(await request.json());
  } catch (error) {
    const message =
      error instanceof z.ZodError
        ? error.issues[0]?.message ?? "Invalid form data."
        : "Invalid request body.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  // Only the filter fields are read. Name, GPA, film, profile and notes are
  // ignored here so nothing private influences or reaches the response.
  const preview = buildPublicPreview({
    desiredLevels: body.desiredLevels,
    statesRegions: body.statesRegions,
    footballType: body.footballType,
    position: body.position,
    gradYear: body.gradYear,
    currentLevel: body.currentLevel,
  });

  return NextResponse.json(preview, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
