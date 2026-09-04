import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";
import { createFixtureProvider } from "./providers";
import type {
  FitMapProviderLookup,
  FitMapProviderRecord,
  FitMapProviderResult,
  FitMapResearchProvider,
  FitMapResearchProviderId,
  FitMapResearchSourceInput,
} from "./types";

export interface CuratedResearchDataset {
  records: FitMapProviderRecord[];
}

function emptyOrRecords(
  records: FitMapProviderRecord[],
): FitMapProviderResult {
  if (records.length === 0) {
    return { ok: false, code: "not_found", message: "No curated records." };
  }
  return { ok: true, records };
}

function matchesLookup(lookup: FitMapProviderLookup, record: FitMapProviderRecord): boolean {
  const school = lookup.schoolName?.trim().toLowerCase();
  if (!school) return true;
  const title = record.source.sourceTitle.toLowerCase();
  return title.includes(school);
}

export function createCuratedProvider(
  id: FitMapResearchProviderId,
  dataset: CuratedResearchDataset,
): FitMapResearchProvider {
  return createFixtureProvider(id, (lookup) => {
    return emptyOrRecords(dataset.records.filter((record) => matchesLookup(lookup, record)));
  });
}

export function officialUrlRecord(
  lookup: FitMapProviderLookup,
  now = new Date(),
): FitMapProviderResult {
  const url = lookup.officialUrl?.trim() ?? "";
  if (!url) {
    return { ok: false, code: "not_found", message: "No official URL provided." };
  }
  if (!isSafeHttpUrl(url)) {
    return { ok: false, code: "unsafe_url", message: "Official URL is not a safe http(s) URL." };
  }
  const source: FitMapResearchSourceInput = {
    provider: "official_school_url",
    sourceUrl: url,
    sourceTitle: "Official school or athletics URL",
    retrievedAt: now.toISOString(),
    dataYear: String(now.getUTCFullYear()),
    evidenceClass: "declared",
    confidence: "medium",
    reviewerLabel: "official_url_adapter",
    recheckAfter: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000).toISOString(),
  };
  return {
    ok: true,
    records: [
      {
        source,
        facts: [{ factKind: "official_url", factKey: "homepage", factValue: url }],
      },
    ],
  };
}

export function createOfficialUrlProvider(): FitMapResearchProvider {
  return {
    id: "official_school_url",
    async fetchRecords(lookup, ctx) {
      return officialUrlRecord(lookup, ctx?.now);
    },
  };
}

export function defaultCuratedProviders(dataset?: Partial<Record<FitMapResearchProviderId, CuratedResearchDataset>>): Record<
  Exclude<FitMapResearchProviderId, "college_scorecard" | "official_school_url">,
  FitMapResearchProvider
> {
  const empty: CuratedResearchDataset = { records: [] };
  return {
    ipeds: createCuratedProvider("ipeds", dataset?.ipeds ?? empty),
    ncaa: createCuratedProvider("ncaa", dataset?.ncaa ?? empty),
    ed_campus_safety: createCuratedProvider(
      "ed_campus_safety",
      dataset?.ed_campus_safety ?? empty,
    ),
    census_acs: createCuratedProvider("census_acs", dataset?.census_acs ?? empty),
    noaa_climate: createCuratedProvider("noaa_climate", dataset?.noaa_climate ?? empty),
    bea_rpp: createCuratedProvider("bea_rpp", dataset?.bea_rpp ?? empty),
    athlete_houze_review: createCuratedProvider(
      "athlete_houze_review",
      dataset?.athlete_houze_review ?? empty,
    ),
  };
}
