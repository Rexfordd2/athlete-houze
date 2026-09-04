export { buildCoachTracker, detectStaffChanges, PROGRAM_INFO_CHANGED_ALERT } from "./coach-tracker";
export { createCollegeScorecardProvider, collegeScorecardApiKeyFromEnv } from "./college-scorecard";
export {
  createCuratedProvider,
  createOfficialUrlProvider,
  defaultCuratedProviders,
  officialUrlRecord,
} from "./curated-providers";
export { ingestFitMapResearch } from "./ingest";
export {
  FitMapResearchValidationError,
  researchSourceIdempotencyKey,
  sourceIsStale,
  validateResearchSource,
} from "./provenance";
export {
  createFixtureProvider,
  fetchFromRegistry,
  missingApiKeyResult,
  type FitMapProviderRegistry,
} from "./providers";
export { createDefaultFitMapResearchRegistry } from "./registry";
export {
  parseFitMapResearchReviewAction,
  reviewFitMapResearchFact,
  reviewFitMapResearchQueue,
  FITMAP_RESEARCH_REVIEW_ACTIONS,
} from "./review";
export {
  FOOTBALL_STYLE_TAGS,
  classifyStyleEvidence,
  isKnownFootballStyleTag,
  normalizeStyleTag,
  summarizeStyleTags,
} from "./style-taxonomy";
export {
  FITMAP_RESEARCH_PROVIDERS,
  FITMAP_RESEARCH_EVIDENCE_CLASSES,
  FITMAP_RESEARCH_FACT_KINDS,
  type FitMapResearchProviderId,
} from "./types";
