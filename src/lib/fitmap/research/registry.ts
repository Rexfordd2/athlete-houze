import "server-only";

import { createCollegeScorecardProvider } from "./college-scorecard";
import {
  createOfficialUrlProvider,
  defaultCuratedProviders,
  type CuratedResearchDataset,
} from "./curated-providers";
import type { FitMapProviderRegistry } from "./providers";
import type { FitMapResearchProvider, FitMapResearchProviderId } from "./types";

export function createDefaultFitMapResearchRegistry(options?: {
  scorecardFetch?: typeof fetch;
  scorecardApiKey?: string | null;
  curated?: Partial<Record<FitMapResearchProviderId, CuratedResearchDataset>>;
  overrides?: Partial<Record<FitMapResearchProviderId, FitMapResearchProvider>>;
}): FitMapProviderRegistry {
  const curated = defaultCuratedProviders(options?.curated);
  return {
    college_scorecard: createCollegeScorecardProvider({
      fetchImpl: options?.scorecardFetch,
      apiKey: options?.scorecardApiKey,
    }),
    official_school_url: createOfficialUrlProvider(),
    ...curated,
    ...options?.overrides,
  };
}
