export {
  derivePositionOpportunity,
  POSITION_OPPORTUNITY_EVIDENCE_KINDS,
  POSITION_OPPORTUNITY_STATUSES,
  type PositionOpportunityEvidence,
  type PositionOpportunityResult,
  type PositionOpportunityStatus,
} from "./derive";
export {
  createMemoryOpportunityMomentumStore,
  resetMemoryOpportunityMomentumStoreForTests,
} from "./store-memory";
export type { OpportunityMomentumStore } from "./store.types";
export {
  OpportunityOwnershipError,
  isValidOpportunityOwner,
  normalizeOpportunityOwner,
  type OpportunityOwner,
} from "./ownership";
