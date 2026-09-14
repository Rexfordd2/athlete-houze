import type { FootballPhaseCategory } from "../taxonomy-v1";
import type { FitMapEvalV2FactorId } from "./config";

export const SCHEME_PHASES: FootballPhaseCategory[] = [
  "personnel",
  "formation",
  "run",
  "pass",
  "operating",
  "fronts",
  "coverage",
  "pressure",
];

export const ROLE_PHASES: FootballPhaseCategory[] = [
  "qb",
  "rb",
  "wr",
  "te",
  "ol",
  "center",
  "guard",
  "tackle",
  "dl",
  "lb",
  "cb",
  "safety",
  "special_teams",
];

/** Athlete key -> program key pairs for technique transfer. Same-key matches are implied. */
export const TECHNIQUE_TRANSFER_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["ol.inside_zone_combos", "run.inside_zone"],
  ["ol.wide_zone_reach", "run.wide_zone"],
  ["ol.duo_displacement", "run.duo"],
  ["ol.power_down_blocks", "run.power"],
  ["ol.counter_pull", "run.counter"],
  ["ol.pin_pull", "run.pin_pull"],
  ["qb.shotgun_operation", "formation.shotgun"],
  ["qb.under_center_operation", "formation.under_center"],
  ["qb.rpo_decision", "pass.rpo"],
  ["qb.zone_read_decision", "run.zone_read"],
  ["qb.play_action_boot", "pass.play_action"],
  ["qb.play_action_boot", "pass.boot_movement_pass"],
  ["wr.motion_receiver", "formation.pre_snap_motion"],
  ["wr.mesh_crossers", "pass.mesh_shallow"],
  ["wr.screen_yac", "pass.screens"],
  ["wr.vertical_routes", "pass.vertical_shots"],
  ["wr.slot", "wr.slot"],
];

export function factorHasPhase(
  factor: FitMapEvalV2FactorId,
  phase: FootballPhaseCategory,
): boolean {
  if (factor === "scheme_experience") return SCHEME_PHASES.includes(phase);
  if (factor === "role_transferability") return ROLE_PHASES.includes(phase);
  return false;
}
