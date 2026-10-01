export * from "./types";
export {
  PITCH_DECK_SLIDES,
  PUBLIC_SAFE_CLOSING_LINE,
  TRUST_PROMISE,
} from "./deck-slides";
export { getPublicDemoSummary } from "./get-public-demo-summary";
export {
  getInvestorProofSummary,
  getInvestorProofSummaryStatic,
  buildEvidenceFromData,
} from "./get-investor-proof-summary";
export {
  isDemoGtmProofData,
  isDemoPilotProofData,
  KNOWN_DEMO_GTM_CONTACT_NAMES,
} from "./detect-demo-proof-data";
