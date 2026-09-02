import { NextResponse } from "next/server";
import { ownershipErrorResponse, requireApiOperator } from "@/lib/auth/api-guards";
import { OwnershipAuthorizationError } from "@/lib/auth";
import { assertOperatorUiEnabled } from "@/lib/dev/mvp-guards";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import { buildCollegeCoverageReport } from "@/lib/college-universe/coverage";
import { getCollegeUniverseStore } from "@/lib/college-universe/get-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    assertOperatorUiEnabled({
      token: url.searchParams.get("token") ?? undefined,
      headerToken:
        request.headers.get("x-operator-token") ??
        request.headers.get("x-athlete-houze-operator-token") ??
        undefined,
    });
    await requireApiOperator(request);
  } catch {
    return ownershipErrorResponse(new OwnershipAuthorizationError());
  }

  try {
    const report = await buildCollegeCoverageReport(getCollegeUniverseStore());
    return NextResponse.json({ report });
  } catch (error) {
    if (isSchemaNotReadyError(error)) {
      return NextResponse.json(
        { error: "Service unavailable", code: "SCHEMA_NOT_READY" },
        { status: 503 },
      );
    }
    return ownershipErrorResponse(error);
  }
}
