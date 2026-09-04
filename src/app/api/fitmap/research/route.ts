import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ownershipErrorResponse,
  requireApiOperator,
  schemaNotReadyJsonResponse,
} from "@/lib/auth/api-guards";
import { OwnershipAuthorizationError } from "@/lib/auth";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import { assertOperatorUiEnabled, redactErrorForClient } from "@/lib/dev/mvp-guards";
import { FITMAP_RESEARCH_DISCLAIMER } from "@/lib/fitmap/copy";
import { getFitMapResearchStore } from "@/lib/fitmap/research/get-research-store";
import { ingestFitMapResearch } from "@/lib/fitmap/research/ingest";
import { createDefaultFitMapResearchRegistry } from "@/lib/fitmap/research/registry";
import { FitMapResearchValidationError } from "@/lib/fitmap/research/provenance";
import { isFitMapResearchProviderId } from "@/lib/fitmap/research/types";

export const dynamic = "force-dynamic";

const ingestSchema = z.object({
  programProfileId: z.string().uuid().optional().nullable(),
  providerId: z.string().optional(),
  schoolName: z.string().optional(),
  ipedsId: z.string().optional(),
  officialUrl: z.string().optional(),
  organizationId: z.string().optional(),
});

function researchErrorResponse(error: unknown, fallback: string): NextResponse {
  if (isSchemaNotReadyError(error)) {
    return schemaNotReadyJsonResponse();
  }
  if (error instanceof FitMapResearchValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json(
    { error: redactErrorForClient(error, fallback) },
    { status: 400 },
  );
}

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
  } catch {
    return ownershipErrorResponse(new OwnershipAuthorizationError());
  }

  try {
    const url = new URL(request.url);
    const programProfileId = url.searchParams.get("programProfileId");
    const store = getFitMapResearchStore();
    const [queue, sources, facts] = await Promise.all([
      store.listQueue("open"),
      store.listSources(programProfileId),
      store.listFactsForReview(programProfileId),
    ]);
    const staffChanges = programProfileId
      ? await store.listStaffChanges(programProfileId)
      : [];
    return NextResponse.json({
      disclaimer: FITMAP_RESEARCH_DISCLAIMER,
      queue,
      sources,
      facts,
      staffChanges,
    });
  } catch (error) {
    if (isSchemaNotReadyError(error)) {
      return NextResponse.json({
        disclaimer: FITMAP_RESEARCH_DISCLAIMER,
        queue: [],
        sources: [],
        facts: [],
        staffChanges: [],
        code: "SCHEMA_NOT_READY",
      });
    }
    return researchErrorResponse(error, "Could not load research review.");
  }
}

export async function POST(request: Request) {
  try {
    await requireApiOperator(request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  try {
    const parsed = ingestSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid ingest payload." }, { status: 400 });
    }
    const rawProviderId = parsed.data.providerId;
    if (rawProviderId && !isFitMapResearchProviderId(rawProviderId)) {
      return NextResponse.json({ error: "Unknown research provider." }, { status: 400 });
    }
    const providerId = rawProviderId && isFitMapResearchProviderId(rawProviderId)
      ? rawProviderId
      : undefined;
    const result = await ingestFitMapResearch({
      store: getFitMapResearchStore(),
      programProfileId: parsed.data.programProfileId,
      providerId,
      lookup: {
        programProfileId: parsed.data.programProfileId,
        schoolName: parsed.data.schoolName,
        ipedsId: parsed.data.ipedsId,
        officialUrl: parsed.data.officialUrl,
        organizationId: parsed.data.organizationId,
      },
      registry: createDefaultFitMapResearchRegistry(),
    });
    return NextResponse.json({
      disclaimer: FITMAP_RESEARCH_DISCLAIMER,
      result,
    });
  } catch (error) {
    return researchErrorResponse(error, "Could not ingest research.");
  }
}
