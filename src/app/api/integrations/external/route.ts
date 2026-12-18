import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireApiAthleteRead } from "@/lib/auth/api-guards";
import { EXTERNAL_PROVIDERS } from "@/lib/integrations/external/catalog";
import { PROVIDER_IMPORT_KINDS } from "@/lib/integrations/external/importers";
import { isOAuthProvider, oauthReadiness } from "@/lib/integrations/external/oauth";
import { listExternalConnections } from "@/lib/integrations/external/store";
import { externalErrorResponse } from "@/lib/integrations/external/http";

export const dynamic = "force-dynamic";

/**
 * Catalog of outside sports apps and how each one connects. With ?athleteId,
 * also returns that athlete's links (never tokens).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const athleteParam = url.searchParams.get("athleteId");
  const catalog = EXTERNAL_PROVIDERS.filter((p) => !p.notPlanned).map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    accessModel: p.accessModel,
    paths: p.houzePaths,
    data: p.data,
    healthData: p.healthData,
    importKinds: PROVIDER_IMPORT_KINDS[p.id] ?? [],
    oauthReady: isOAuthProvider(p.id) ? oauthReadiness(p.id).ready : false,
    note: p.accessNote,
  }));
  if (!athleteParam) return NextResponse.json({ providers: catalog });

  const athleteId = z.string().uuid().safeParse(athleteParam);
  if (!athleteId.success) return NextResponse.json({ error: "Invalid athlete" }, { status: 400 });
  try {
    await requireApiAthleteRead(athleteId.data, "journey");
    const connections = await listExternalConnections(db, athleteId.data);
    return NextResponse.json({ providers: catalog, connections });
  } catch (error) {
    return externalErrorResponse(error, request);
  }
}
