export { INTEGRATION_REGISTRY, getIntegration, ingestCapableProviders } from "./registry";
export type {
  IntegrationDefinition,
  IntegrationProvider,
  IntegrationStatus,
} from "./registry";
export {
  extractSignalsFromReport,
  extractSignalsFromReports,
  upsertSignals,
  signalIdentityKey,
  trendForNumericSignal,
  numericSeries,
} from "./signals";
export type { AthleteSignal, SignalCategory, MetricTrend } from "./signals";
export {
  freshnessFromTimestamp,
  lifecycleFromHints,
  isCurrentEvidence,
  isMissingOrStale,
  FRESHNESS_WINDOW_MS,
} from "./freshness";
export type { SourceLifecycle, FreshnessState } from "./freshness";
export { buildIntegrationInventory, graphConnectionPhrase } from "./inventory";
export type { IntegrationInventoryItem } from "./inventory";
export { persistAthleteSignals } from "./persist";
