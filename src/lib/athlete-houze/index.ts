export * from "./types";
export * from "./safety";
export * from "./readiness-labels";
export * from "./value/demo-athlete-input";
export * from "./value/compute-athlete-readiness";
export * from "./value/copyable-outputs";
export * from "./ecosystem-data";
export * from "./athlete-types";
export * from "./stakeholders";
export * from "./mvp-modules";
export * from "./demo-athlete";
export * from "./momentum-scores";
export * from "./autopilot-plan";
export * from "./recruiter-map";
export * from "./football-opportunity-graph";
export * from "./sport-configs";
export * from "./demand-crm";
export * from "./route-map";
export * from "./athlete-nav";
export * from "./proof-package";
export * from "./system-stack";
export * from "./ecosystem-status";

import {
  ATHLETE_TYPES,
  ECOSYSTEM_MODULES,
  USE_CASE_MATRIX,
} from "./ecosystem-data";
import type { AthleteTypeId } from "./types";

export function getModuleById(id: string) {
  return ECOSYSTEM_MODULES.find((m) => m.id === id);
}

export function getAthleteTypeById(id: AthleteTypeId) {
  return ATHLETE_TYPES.find((t) => t.id === id);
}

export function getRelevantUseCases(athleteTypeId: AthleteTypeId) {
  return USE_CASE_MATRIX.filter((row) => row.relevance[athleteTypeId]?.relevant);
}
