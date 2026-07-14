import {
  ATHLETE_TYPE_IDS,
  ATHLETE_TYPES,
  END_GOAL_COPY,
  HERO_COPY,
  JOURNEY_STEPS,
  MOCKUP_DISCLAIMER,
  OUTCOME_DISCLAIMER,
  STAKEHOLDERS,
  TIMELINE_BUCKETS,
  USE_CASE_MATRIX,
  ECOSYSTEM_MODULES as AH_ECOSYSTEM_MODULES,
} from "@/lib/athlete-houze/ecosystem-data";
import { toLegacyModuleStatus } from "@/lib/athlete-houze/types";
import type { EcosystemModule } from "./types";

export {
  ATHLETE_TYPE_IDS,
  ATHLETE_TYPES,
  END_GOAL_COPY,
  HERO_COPY,
  JOURNEY_STEPS,
  MOCKUP_DISCLAIMER,
  OUTCOME_DISCLAIMER,
  STAKEHOLDERS,
  TIMELINE_BUCKETS,
  USE_CASE_MATRIX,
};

export const ECOSYSTEM_MODULES: EcosystemModule[] = AH_ECOSYSTEM_MODULES.map(
  (module) => ({
    ...module,
    status: toLegacyModuleStatus(module.status),
  }),
);
