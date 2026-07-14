export * from "./types";
export * from "./ecosystem-data";
export * from "./visual-map-data";

import {
  ATHLETE_TYPES,
  ECOSYSTEM_MODULES,
  USE_CASE_MATRIX,
} from "./ecosystem-data";
import type { AthleteTypeId } from "./types";

/** Modules hidden from customer-facing ecosystem visuals (founder/internal only). */
export const FOUNDER_INTERNAL_MODULE_IDS = new Set(["demand-crm"]);

export function getCustomerFacingEcosystemModules<
  T extends { id: string },
>(modules: readonly T[]): T[] {
  return modules.filter((m) => !FOUNDER_INTERNAL_MODULE_IDS.has(m.id));
}

export function getModuleById(id: string) {
  return ECOSYSTEM_MODULES.find((m) => m.id === id);
}

export function getAthleteTypeById(id: AthleteTypeId) {
  return ATHLETE_TYPES.find((t) => t.id === id);
}

export function getRelevantUseCases(athleteTypeId: AthleteTypeId) {
  return USE_CASE_MATRIX.filter((row) => row.relevance[athleteTypeId]?.relevant);
}
