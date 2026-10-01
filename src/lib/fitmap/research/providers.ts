import type {
  FitMapProviderLookup,
  FitMapProviderResult,
  FitMapResearchProvider,
  FitMapResearchProviderId,
} from "./types";

export type FitMapProviderRegistry = Partial<
  Record<FitMapResearchProviderId, FitMapResearchProvider>
>;

export function createFixtureProvider(
  id: FitMapResearchProviderId,
  handler: (
    lookup: FitMapProviderLookup,
    ctx?: { now?: Date },
  ) => Promise<FitMapProviderResult> | FitMapProviderResult,
): FitMapResearchProvider {
  return {
    id,
    async fetchRecords(lookup, ctx) {
      return handler(lookup, ctx);
    },
  };
}

export function missingApiKeyResult(
  provider: FitMapResearchProviderId,
): FitMapProviderResult {
  return {
    ok: false,
    code: "missing_api_key",
    message: `${provider} requires a server-side API key.`,
  };
}

export function providerFailureResult(
  provider: FitMapResearchProviderId,
  message = "Provider request failed.",
): FitMapProviderResult {
  return { ok: false, code: "provider_failure", message: `${provider}: ${message}` };
}

export function notFoundResult(provider: FitMapResearchProviderId): FitMapProviderResult {
  return { ok: false, code: "not_found", message: `${provider} returned no records.` };
}

export async function fetchFromRegistry(
  registry: FitMapProviderRegistry,
  providerId: FitMapResearchProviderId,
  lookup: FitMapProviderLookup,
  ctx?: { now?: Date },
): Promise<FitMapProviderResult> {
  const provider = registry[providerId];
  if (!provider) {
    return { ok: false, code: "unsupported", message: `No adapter for ${providerId}.` };
  }
  return provider.fetchRecords(lookup, ctx);
}
