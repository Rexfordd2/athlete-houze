import { NextResponse } from "next/server";
import { ownershipErrorResponse } from "@/lib/auth/api-guards";
import { AuthenticationRequiredError, requireAuthenticatedIdentity } from "@/lib/auth/identity";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import { getCollegeUniverseStore } from "@/lib/college-universe/get-store";
import {
  publicPayloadHasInternalIds,
  searchCollegesPage,
} from "@/lib/college-universe/search";
import type { CollegeSearchFilters } from "@/lib/college-universe/search";

export const dynamic = "force-dynamic";

function readList(value: string | null, maxItems = 50): string[] | undefined {
  if (!value) return undefined;
  const items = Array.from(
    new Set(value.split(",").map((item) => item.trim()).filter(Boolean)),
  ).slice(0, maxItems);
  return items.length > 0 ? items : undefined;
}

function readNumber(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export async function GET(request: Request) {
  try {
    await requireAuthenticatedIdentity();
  } catch (error) {
    return ownershipErrorResponse(error instanceof AuthenticationRequiredError ? error : error);
  }

  try {
    const url = new URL(request.url);
    const filters: CollegeSearchFilters = {
      query: url.searchParams.get("q") ?? undefined,
      city: url.searchParams.get("city") ?? undefined,
      state: url.searchParams.get("state") ?? undefined,
      states: readList(url.searchParams.get("states")),
      institutionType: url.searchParams.get("institutionType") ?? undefined,
      ownershipControl: url.searchParams.get("ownership") ?? undefined,
      degreeLevel: url.searchParams.get("degreeLevel") ?? undefined,
      governingBody: url.searchParams.get("governingBody") ?? undefined,
      division: url.searchParams.get("division") ?? undefined,
      levels: readList(url.searchParams.get("levels")),
      conference: url.searchParams.get("conference") ?? undefined,
      sport: url.searchParams.get("sport") ?? undefined,
      intendedMajor: url.searchParams.get("major") ?? undefined,
      campusEnvironment: url.searchParams.get("campusEnvironment") ?? undefined,
      footballStatus: (url.searchParams.get("footballStatus") as CollegeSearchFilters["footballStatus"]) ?? "any",
      includeNonDegreeGranting: url.searchParams.get("includeNonDegree") === "1",
      minPopulation: readNumber(url.searchParams.get("minPopulation")),
      maxPopulation: readNumber(url.searchParams.get("maxPopulation")),
      maxNetPrice: readNumber(url.searchParams.get("maxNetPrice")),
      originLat: readNumber(url.searchParams.get("lat")),
      originLon: readNumber(url.searchParams.get("lon")),
      maxDistanceMiles: readNumber(url.searchParams.get("maxDistanceMiles")),
    };
    const page = await searchCollegesPage(getCollegeUniverseStore(), filters, {
      page: readNumber(url.searchParams.get("page")) ?? 1,
      pageSize: readNumber(url.searchParams.get("pageSize")) ?? 25,
    });
    const payload = {
      results: page.results,
      count: page.results.length,
      total: page.total,
      page: page.page,
      pageSize: page.pageSize,
    };
    if (publicPayloadHasInternalIds(payload)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(payload);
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
