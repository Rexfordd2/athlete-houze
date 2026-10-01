import "server-only";

import {
  assertDevSeedPackageSafe,
  buildDevSeedWeeklyPackage,
} from "./dev-seed-session";
import type { RecruitingEngineBuildRequest } from "./recruiting-engine-contract";
import type {
  RecruitingEngineAdapter,
  RecruitingEngineBuildContext,
  RecruitingEngineBuildOutcome,
} from "./recruiting-engine-adapter.types";
import {
  buildEngineFailureFromMessage,
  buildEngineSuccess,
  normalizeEnginePackageResult,
} from "./recruiting-engine-adapter.types";

export const devSeedRecruitingEngineAdapter: RecruitingEngineAdapter = {
  mode: "dev_seed",

  async buildPackage(
    request: RecruitingEngineBuildRequest,
    context: RecruitingEngineBuildContext,
  ): Promise<RecruitingEngineBuildOutcome> {
    try {
      await context.onLog?.("Building demo recruiting package.");
      const pkg = buildDevSeedWeeklyPackage(request.athlete_id);
      assertDevSeedPackageSafe(pkg);
      return buildEngineSuccess(normalizeEnginePackageResult(pkg));
    } catch {
      return buildEngineFailureFromMessage(
        "Demo recruiting package could not be created.",
        "RECRUITING_ENGINE_DEV_SEED_FAILED",
        false,
      );
    }
  },
};
