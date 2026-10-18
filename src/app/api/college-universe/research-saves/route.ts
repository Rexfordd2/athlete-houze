import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authorizeResearchAthlete,
  isResearchAuthorization,
  researchRouteError,
} from "@/lib/college-universe/research-http";
import { getCollegeUniverseStore } from "@/lib/college-universe/get-store";

export const dynamic = "force-dynamic";

const saveSchema = z.object({
  athleteId: z.string().uuid(),
  institutionPublicKey: z.string().min(1),
  listKind: z.enum(["research", "shortlist"]).optional(),
  remove: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    const athleteId = new URL(request.url).searchParams.get("athleteId") ?? undefined;
    const auth = await authorizeResearchAthlete({ athleteId, mode: "read" });
    if (!isResearchAuthorization(auth)) return auth;
    const rows = await getCollegeUniverseStore().listResearch(auth.ownerSubject, auth.athleteId);
    return NextResponse.json({
      athleteId: auth.athleteId,
      saves: await Promise.all(
        rows.map(async (row) => {
          const institution = await getCollegeUniverseStore().getInstitutionByPublicKey(
            row.institutionPublicKey,
          );
          return {
            institutionPublicKey: row.institutionPublicKey,
            officialName: institution?.officialName ?? row.institutionPublicKey,
            listKind: row.listKind,
            athleteId: row.athleteId,
            createdAt: row.createdAt,
          };
        }),
      ),
    });
  } catch (error) {
    return researchRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = saveSchema.parse(await request.json());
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
    if (body.remove) {
      const removed = await store.deleteResearch({
        ownerSubject: auth.ownerSubject,
        athleteId: auth.athleteId,
        institutionPublicKey: body.institutionPublicKey,
        listKind: body.listKind,
      });
      if (!removed) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      return NextResponse.json({
        saved: false,
        removed: true,
        athleteId: auth.athleteId,
        institutionPublicKey: body.institutionPublicKey,
        listKind: body.listKind ?? "research",
      });
    }
    const saved = await store.saveResearch({
      ownerSubject: auth.ownerSubject,
      athleteId: auth.athleteId,
      institutionPublicKey: body.institutionPublicKey,
      listKind: body.listKind,
    });
    return NextResponse.json({
      saved: true,
      created: saved.created,
      athleteId: saved.record.athleteId,
      institutionPublicKey: saved.record.institutionPublicKey,
      listKind: saved.record.listKind,
    });
  } catch (error) {
    return researchRouteError(error);
  }
}
