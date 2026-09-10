import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { redactErrorForClient } from "@/lib/dev/mvp-guards";
import { createPassportShareLink, resolveShareExpiresAt, PassportShareLinkError } from "@/lib/passport";
import { authorizePassportWrite } from "@/lib/passport/authorize-passport-entity";
import { ownershipErrorResponse } from "@/lib/auth/api-guards";
import {
  checkRateLimit,
  clientKeyFromRequest,
} from "@/lib/security/rate-limit";

const bodySchema = z.object({
  passportId: z.string().uuid(),
  audience: z.enum(["parent", "coach", "recruiter", "sponsor", "operator", "demo"]),
  expiresInDays: z.union([z.literal(7), z.literal(30), z.literal(90)]).optional(),
  expiresAt: z.string().optional(),
});

export async function POST(request: Request) {
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;
  const limited = checkRateLimit(
    clientKeyFromRequest({ ip, route: "passport-share-link" }),
    { limit: 20, windowMs: 60_000 },
  );
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil(limited.retryAfterMs / 1000)),
        },
      },
    );
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    // Share links are created from the caller's relationship to the passport's
    // athlete, not from an allowlist of athlete ids.
    const { passport, actor } = await authorizePassportWrite(body.passportId);
    let expiresAt: Date | undefined;
    try {
      expiresAt = resolveShareExpiresAt({
        expiresAt: body.expiresAt,
        expiresInDays: body.expiresInDays,
      });
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error ? error.message : "Share expiry is invalid",
        },
        { status: 400 },
      );
    }
    const result = await createPassportShareLink(db, {
      athleteId: passport.athleteId,
      passportId: body.passportId,
      audience: body.audience,
      expiresAt,
      actor,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof PassportShareLinkError) {
      return NextResponse.json(
        { error: error.message, code: "share_ineligible" },
        { status: error.httpStatus },
      );
    }
    if (
      error instanceof Error &&
      (error.name === "OwnershipAuthorizationError" ||
        error.name === "AuthenticationRequiredError" ||
        error.name === "AccountDisabledError")
    ) {
      return ownershipErrorResponse(error);
    }
    return NextResponse.json(
      { error: redactErrorForClient(error, "Share link creation failed") },
      { status: 500 },
    );
  }
}
