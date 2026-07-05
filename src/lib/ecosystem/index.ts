export * from "./types";
export * from "./ecosystem-data";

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
