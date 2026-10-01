import { NextResponse } from "next/server";
import { ownershipErrorResponse } from "@/lib/auth/api-guards";
import { AuthenticationRequiredError, requireAuthenticatedIdentity } from "@/lib/auth/identity";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import { getCollegeUniverseStore } from "@/lib/college-universe/get-store";
import {
  getPublicInstitutionDetail,
  publicPayloadHasInternalIds,
} from "@/lib/college-universe/search";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ publicKey: string }> },
) {
  try {
    await requireAuthenticatedIdentity();
  } catch (error) {
    return ownershipErrorResponse(error instanceof AuthenticationRequiredError ? error : error);
  }

  try {
    const { publicKey } = await context.params;
    const detail = await getPublicInstitutionDetail(
      getCollegeUniverseStore(),
      decodeURIComponent(publicKey),
    );
    if (!detail) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (publicPayloadHasInternalIds(detail)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ institution: detail });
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
