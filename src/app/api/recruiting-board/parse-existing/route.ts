import { NextResponse } from "next/server";
import { parseWeeklyPackageFromDir } from "@/lib/recruiting-board/parse-weekly-package";
import { gatePackageForClient } from "@/lib/recruiting-board/safety-gates";
import {
  assertParseExistingEnabled,
  ParseExistingBlockedError,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import {
  checkRateLimit,
  clientKeyFromRequest,
} from "@/lib/security/rate-limit";

/** Dev/demo helper: parse existing engine outputs without running Python. */
export async function GET(request: Request) {
  try {
    assertParseExistingEnabled();
  } catch (error) {
    if (error instanceof ParseExistingBlockedError) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    throw error;
  }

  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;
  const limited = checkRateLimit(
    clientKeyFromRequest({ ip, route: "parse-existing" }),
    { limit: 10, windowMs: 60_000 },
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

  try {
    const pkg = await parseWeeklyPackageFromDir();
    return NextResponse.json(
      gatePackageForClient("demo-existing-package", "completed", "done", pkg, []),
    );
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Could not parse existing package.") },
      { status: 500 },
    );
  }
}
