import { NextResponse } from "next/server";
import { z } from "zod";
import { ownershipErrorResponse } from "@/lib/auth/api-guards";
import { AuthenticationRequiredError, requireAuthenticatedIdentity } from "@/lib/auth/identity";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import { getCollegeUniverseStore } from "@/lib/college-universe/get-store";

export const dynamic = "force-dynamic";

const saveSchema = z.object({
  institutionPublicKey: z.string().min(1),
  listKind: z.enum(["research", "shortlist"]).optional(),
});

export async function GET() {
  try {
    const identity = await requireAuthenticatedIdentity();
    const rows = await getCollegeUniverseStore().listResearch(identity.subject);
    return NextResponse.json({
      saves: rows.map((row) => ({
        institutionPublicKey: row.institutionPublicKey,
        listKind: row.listKind,
        createdAt: row.createdAt,
      })),
    });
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

export async function POST(request: Request) {
  try {
    const identity = await requireAuthenticatedIdentity();
    const body = saveSchema.parse(await request.json());
    const store = getCollegeUniverseStore();
    const institution = await store.getInstitutionByPublicKey(body.institutionPublicKey);
    if (!institution) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const saved = await store.saveResearch({
      ownerSubject: identity.subject,
      institutionPublicKey: body.institutionPublicKey,
      listKind: body.listKind,
    });
    return NextResponse.json({
      saved: true,
      created: saved.created,
      institutionPublicKey: saved.record.institutionPublicKey,
      listKind: saved.record.listKind,
    });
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
