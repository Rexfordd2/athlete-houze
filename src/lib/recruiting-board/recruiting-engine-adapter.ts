import "server-only";

import { devSeedRecruitingEngineAdapter } from "./recruiting-engine-dev-seed-adapter";
import { externalRecruitingEngineAdapter } from "./recruiting-engine-external-adapter";
import type { RecruitingEngineMode } from "./recruiting-engine-env";
import {
  resolveRecruitingEngineMode,
  validateRecruitingEngineModeForRuntime,
} from "./recruiting-engine-env";
import type { RecruitingEngineAdapter } from "./recruiting-engine-adapter.types";

// Local adapter (Python / child_process / fs) is loaded only via dynamic import
// when mode === "local", so Cloudflare Worker bundles never pull Node builtins.

export type {
  RecruitingEngineBuildContext,
  RecruitingEngineBuildOutcome,
  RecruitingEngineAdapter,
} from "./recruiting-engine-adapter.types";

export type {
  RecruitingEngineBuildRequest,
  RecruitingEngineBuildResponse,
  RecruitingEngineCreateJobResponse,
  RecruitingEngineError,
  RecruitingEngineJobStatus,
  RecruitingEngineJobStatusCode,
  RecruitingEnginePackageResult,
} from "./recruiting-engine-contract";

export type { RecruitingEngineMode } from "./recruiting-engine-env";

export {
  getRecruitingEngineServiceToken,
  getRecruitingEngineServiceUrl,
  isCloudflareWorkersRuntime,
  resolveRecruitingEngineMode,
  sourceTypeForEngineMode,
  validateRecruitingEngineModeForRuntime,
} from "./recruiting-engine-env";

export {
  intakeToEngineBuildRequest,
  parsedWeeklyPackageToEngineResult,
  engineResultToParsedWeeklyPackage,
} from "./recruiting-engine-contract";

export { createExternalRecruitingEngineAdapter } from "./recruiting-engine-external-adapter";
export {
  createExternalRecruitingEngineClient,
  EXTERNAL_ENGINE_POLL_INTERVAL_MS,
} from "./recruiting-engine-external-adapter";
export type {
  ExternalJobCreateOutcome,
  ExternalJobResultOutcome,
  ExternalJobStatusOutcome,
  ExternalRecruitingEngineClient,
} from "./recruiting-engine-external-adapter";

let adapterOverride: RecruitingEngineAdapter | null = null;

export async function getRecruitingEngineAdapter(
  mode: RecruitingEngineMode = resolveRecruitingEngineMode(),
): Promise<RecruitingEngineAdapter> {
  if (adapterOverride) {
    return adapterOverride;
  }

  switch (mode) {
    case "local": {
      const { localRecruitingEngineAdapter } = await import(
        "./recruiting-engine-local-adapter"
      );
      return localRecruitingEngineAdapter;
    }
    case "external":
      return externalRecruitingEngineAdapter;
    case "dev_seed":
      return devSeedRecruitingEngineAdapter;
  }
}

export function setRecruitingEngineAdapterForTests(
  adapter: RecruitingEngineAdapter | null,
): void {
  adapterOverride = adapter;
}

export function assertRecruitingEngineReady(
  mode: RecruitingEngineMode = resolveRecruitingEngineMode(),
) {
  return validateRecruitingEngineModeForRuntime(mode);
}
