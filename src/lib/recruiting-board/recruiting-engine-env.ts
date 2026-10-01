import "server-only";

import type { RecruitingEngineError } from "./recruiting-engine-contract";
import {
  getRecruitingEngineServiceToken as getToken,
  getRecruitingEngineServiceUrl as getUrl,
  isCloudflareWorkersRuntime as isWorkers,
  normalizeRecruitingEngineMode as normalizeMode,
  resolveRecruitingEngineMode as resolveMode,
  sourceTypeForEngineMode as sourceType,
  validateRecruitingEngineModeForRuntime as validateMode,
  type RecruitingEngineMode,
} from "./recruiting-engine-mode";

export type { RecruitingEngineMode } from "./recruiting-engine-mode";

export const isCloudflareWorkersRuntime = isWorkers;
export const normalizeRecruitingEngineMode = normalizeMode;
export const resolveRecruitingEngineMode = resolveMode;
export const getRecruitingEngineServiceUrl = getUrl;
export const getRecruitingEngineServiceToken = getToken;
export const sourceTypeForEngineMode = sourceType;

export function validateRecruitingEngineModeForRuntime(
  mode: RecruitingEngineMode,
): RecruitingEngineError | null {
  return validateMode(mode);
}
