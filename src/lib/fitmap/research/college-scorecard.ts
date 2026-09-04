import "server-only";

import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";
import { missingApiKeyResult, providerFailureResult } from "./providers";
import type {
  FitMapProviderLookup,
  FitMapResearchFactDraft,
  FitMapResearchProvider,
} from "./types";

const SCORECARD_BASE = "https://api.data.gov/ed/collegescorecard/v1/schools";

export function collegeScorecardApiKeyFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const key = env.COLLEGE_SCORECARD_API_KEY?.trim();
  return key || null;
}

function scorecardUrl(lookup: FitMapProviderLookup, apiKey: string): string {
  const params = new URLSearchParams({
    api_key: apiKey,
    per_page: "1",
    fields: [
      "id",
      "school.name",
      "school.city",
      "school.state",
      "school.school_url",
      "latest.cost.avg_net_price.overall",
    ].join(","),
  });
  if (lookup.ipedsId) params.set("id", lookup.ipedsId);
  else if (lookup.schoolName) params.set("school.name", lookup.schoolName);
  return `${SCORECARD_BASE}?${params.toString()}`;
}

export function createCollegeScorecardProvider(options?: {
  fetchImpl?: typeof fetch;
  apiKey?: string | null;
}): FitMapResearchProvider {
  return {
    id: "college_scorecard",
    async fetchRecords(lookup, ctx) {
      const apiKey = options?.apiKey ?? collegeScorecardApiKeyFromEnv();
      if (!apiKey) return missingApiKeyResult("college_scorecard");

      const url = scorecardUrl(lookup, apiKey);
      try {
        const fetchImpl = options?.fetchImpl ?? fetch;
        const response = await fetchImpl(url, {
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (!response.ok) {
          return providerFailureResult(
            "college_scorecard",
            `HTTP ${response.status}`,
          );
        }
        const body = (await response.json()) as {
          results?: Array<Record<string, unknown>>;
        };
        const row = body.results?.[0];
        if (!row) {
          return { ok: false, code: "not_found", message: "College Scorecard returned no school." };
        }
        const officialUrl =
          typeof row["school.school_url"] === "string"
            ? row["school.school_url"]
            : null;
        const now = (ctx?.now ?? new Date()).toISOString();
        const year = String(new Date(now).getUTCFullYear());
        const sourceUrl = officialUrl && isSafeHttpUrl(officialUrl)
          ? officialUrl
          : "https://collegescorecard.ed.gov/";
        return {
          ok: true,
          records: [
            {
              source: {
                provider: "college_scorecard",
                sourceUrl,
                sourceTitle: "College Scorecard",
                retrievedAt: now,
                dataYear: year,
                evidenceClass: "declared",
                confidence: "medium",
                reviewerLabel: "college_scorecard_adapter",
                recheckAfter: new Date(
                  new Date(now).getTime() + 180 * 24 * 60 * 60 * 1000,
                ).toISOString(),
              },
              facts: (
                [
                  {
                    factKind: "cost",
                    factKey: "avg_net_price",
                    factValue: row["latest.cost.avg_net_price.overall"] ?? null,
                  },
                  {
                    factKind: "campus",
                    factKey: "school_name",
                    factValue: row["school.name"] ?? lookup.schoolName ?? null,
                  },
                ] satisfies FitMapResearchFactDraft[]
              ).filter((fact) => fact.factValue !== null && fact.factValue !== undefined),
            },
          ],
        };
      } catch {
        return providerFailureResult("college_scorecard");
      }
    },
  };
}
