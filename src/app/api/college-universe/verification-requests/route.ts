import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authorizeResearchAthlete,
  isResearchAuthorization,
  researchRouteError,
} from "@/lib/college-universe/research-http";
import { getCollegeUniverseStore } from "@/lib/college-universe/get-store";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  athleteId: z.string().uuid(),
  institutionPublicKey: z.string().min(1),
  detail: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  try {
    const body = requestSchema.parse(await request.json());
    const auth = await authorizeResearchAthlete({
      athleteId: body.athleteId,
      mode: "write",
    });
    if (!isResearchAuthorization(auth)) return auth;
    const store = getCollegeUniverseStore();
    const institution = await store.getInstitutionByPublicKey(body.institutionPublicKey);
    if (!institution) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const saved = await store.requestVerification({
      ownerSubject: auth.ownerSubject,
      athleteId: auth.athleteId,
      institutionPublicKey: body.institutionPublicKey,
      detail: body.detail,
    });
    return NextResponse.json({
      requested: true,
      created: saved.created,
      athleteId: saved.record.athleteId,
      institutionPublicKey: saved.record.institutionPublicKey,
    });
  } catch (error) {
    return researchRouteError(error);
  }
}
