/**
 * Client-safe FitMap eval v2 types and weights.
 * Server evaluation entry points live in `./evaluate-for-board`.
 */
export {
  FITMAP_EVAL_V2_CONTRACT_VERSION,
  FITMAP_EVAL_V2_COVERAGE_THRESHOLD,
  FITMAP_EVAL_V2_WEIGHTS,
} from "./config";
export { evaluateFootballFitV2 } from "./evaluate";
export type {
  FootballFitStatus,
  FootballFitV2Result,
  EvaluateFootballFitV2Input,
} from "./types";
