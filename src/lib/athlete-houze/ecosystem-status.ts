import { FEATURE_READINESS, type ReadinessLabel } from "./readiness-labels";
import { SYSTEM_MODULES } from "./system-stack";
import type { RouteAvailability, SurfaceStatus } from "./types";

/**
 * Honest release status for ecosystem surfaces.
 * Guided or Beta until persistence and ownership checks pass.
 */
export type EcosystemReleaseStatus = "guided" | "beta" | "live" | "future";

export interface EcosystemStatusEntry {
  id: string;
  name: string;
  aliases: string[];
  href?: string;
  status: EcosystemReleaseStatus;
  readiness: ReadinessLabel;
  surfaceStatus: SurfaceStatus;
  availability: RouteAvailability;
  notes: string;
}

function releaseStatusFor(module: (typeof SYSTEM_MODULES)[number]): EcosystemReleaseStatus {
  if (module.id === "fitmap") return "guided";
  if (module.availability === "future") return "future";
  if (module.availability === "mock") return "guided";
  if (module.id === "recruiter-map" || module.id === "coach-outreach-drafts") return "beta";
  return module.availability === "live" ? "live" : "guided";
}

function surfaceStatusFor(module: (typeof SYSTEM_MODULES)[number]): SurfaceStatus {
  if (module.id === "fitmap") return "live_beta";
  if (module.id === "athlete-passport") return "demo";
  if (module.availability === "future") return "future";
  if (module.layer === "vision") return "internal";
  return "live_beta";
}

function readinessFor(id: string): ReadinessLabel {
  if (id === "fitmap") return FEATURE_READINESS.fitmap ?? "guided-demo";
  if (id === "recruiter-map") return FEATURE_READINESS["recruiter-map-starter"] ?? "guided-demo";
  if (id === "autopilot-plan") return FEATURE_READINESS["seven-day-autopilot"] ?? "usable-now";
  if (id === "athlete-passport") return FEATURE_READINESS["passport-builder"] ?? "usable-now";
  return "mock-data";
}

/**
 * Central ecosystem status registry. Athlete-facing FitMap name is Recruiting FitMap.
 * Persistence and ownership tests must stay green before this entry may move past Guided/Beta.
 */
export const ECOSYSTEM_STATUS_REGISTRY: EcosystemStatusEntry[] = SYSTEM_MODULES.map((module) => ({
  id: module.id,
  name: module.name,
  aliases: module.id === "fitmap" ? ["FitMap"] : module.id === "recruiter-map" ? ["Recruiter Map"] : [],
  href: module.href,
  status: releaseStatusFor(module),
  readiness: readinessFor(module.id),
  surfaceStatus: surfaceStatusFor(module),
  availability: module.availability,
  notes:
    module.id === "fitmap"
      ? "Derived from the current Recruiting Board. Planning aid only — Guided until persistence and ownership checks pass."
      : module.description,
}));

export function getEcosystemStatus(id: string): EcosystemStatusEntry | undefined {
  return ECOSYSTEM_STATUS_REGISTRY.find((entry) => entry.id === id);
}

export function getRecruitingFitMapStatus(): EcosystemStatusEntry {
  const entry = getEcosystemStatus("fitmap");
  if (!entry) {
    throw new Error("Recruiting FitMap is missing from the ecosystem status registry.");
  }
  return entry;
}
