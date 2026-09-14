export const FITMAP_EVAL_V2_CONTRACT_VERSION = "fitmap-eval-v2" as const;

export const FITMAP_EVAL_V2_WEIGHTS = {
  role_transferability: 35,
  scheme_experience: 25,
  technique_responsibility_transfer: 20,
  position_opportunity: 10,
  staff_system_continuity: 10,
} as const;

export type FitMapEvalV2FactorId = keyof typeof FITMAP_EVAL_V2_WEIGHTS;

export const FITMAP_EVAL_V2_COVERAGE_THRESHOLD = 0.6;

export const FITMAP_EVAL_V2_FACTOR_IDS = Object.keys(
  FITMAP_EVAL_V2_WEIGHTS,
) as FitMapEvalV2FactorId[];
