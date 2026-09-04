import { NextResponse } from "next/server";
import { z } from "zod";
import { ownershipErrorResponse } from "@/lib/auth/api-guards";
import { AuthenticationRequiredError, requireAuthenticatedIdentity } from "@/lib/auth/identity";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import { getCollegeUniverseStore } from "@/lib/college-universe/get-store";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  institutionPublicKey: z.string().min(1),
  detail: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  try {
    const identity = await requireAuthenticatedIdentity();
    const body = requestSchema.parse(await request.json());
    const store = getCollegeUniverseStore();
    const institution = await store.getInstitutionByPublicKey(body.institutionPublicKey);
    if (!institution) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    await store.requestVerification({
      ownerSubject: identity.subject,
      institutionPublicKey: body.institutionPublicKey,
      detail: body.detail,
    });
    return NextResponse.json({ requested: true });
  } catch (error) {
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
}
