/**
 * Athlete-facing FitMap copy. Planning aid only — never outcome promises.
 */

export {
  FITMAP_LEGACY_PATH,
  FITMAP_PATH,
  RECRUITING_FITMAP_PATH,
} from "@/lib/athlete-houze/athlete-nav";

export const FITMAP_DISCLAIMER =
  "Recruiting FitMap is a planning aid built from your current Recruiting Board. It does not predict offers, scholarships, coach interest, or admissions. Verify every official source before you act.";

export const FITMAP_INTRO =
  "A derived reading of your safest board targets — college-fit shortlist, comparison, and official source notes already stored on the board. No new scores are invented here.";

export const FITMAP_NO_SESSION_COPY =
  "Open or build a Recruiting Board first. Recruiting FitMap reads that board; it does not create a separate school list.";

export const FITMAP_INVALID_SESSION_COPY =
  "That session link is not valid. Return to Recruiting Board and open Recruiting FitMap from there.";

export const FITMAP_EMPTY_BOARD_COPY =
  "Your board has no targets yet. Finish building the weekly board, then return here for the fit shortlist and comparison.";

export const FITMAP_FAILED_BOARD_COPY =
  "This Recruiting Board did not finish building, so Recruiting FitMap has no targets to read. Return to the board to retry or start a new board.";

export const FITMAP_LOAD_ERROR_COPY =
  "Recruiting FitMap could not load this board. Your Recruiting Board is unchanged — retry from the board, or rebuild if the session expired.";

export const FITMAP_PROVENANCE_INTRO =
  "Source notes below come from stored board fields (official URLs and verification status). They are not a live scrape and not private contact data.";

export const FITMAP_DECISION_INTRO =
  "Mark schools to keep, compare, drop, or review. These are your planning labels on this board — not new scores and not predictions.";

export const FITMAP_DECISION_DISCLAIMER =
  "Keep, compare, and drop are your notes. They do not change engine ranking and do not predict offers, scholarships, or coach interest.";

export const FITMAP_DECISION_NOTE_HINT =
  "Optional note for you and your family. Do not include private phone numbers, emails, or addresses.";

export const FITMAP_DECISION_SAVE_ERROR =
  "Could not save that decision. Your Recruiting Board is unchanged.";

export const FITMAP_DECISION_UNAVAILABLE =
  "Decision saving is not available yet. The derived Recruiting FitMap below is still a planning aid from your current board.";

export const FITMAP_DECISION_LABELS = {
  keep: "Keep",
  compare: "Compare",
  drop: "Drop",
  needs_review: "Needs review",
} as const;

export const FITMAP_EVAL_INTRO =
  "Factor readings use aligned, mixed, conflict, or unknown. Missing facts stay unknown. This is not a grade and not a prediction.";

export const FITMAP_EVAL_DISCLAIMER =
  "Recruiting FitMap factors help you research and organize pathways. They do not predict admission, scholarships, offers, roster spots, or playing time.";

export const FITMAP_FACTOR_STATUS_LABELS = {
  aligned: "Aligned",
  mixed: "Mixed",
  conflict: "Conflict",
  unknown: "Unknown",
} as const;

export const FITMAP_RESEARCH_PATH = "/dashboard/fitmap-research";

export const FITMAP_RESEARCH_INTRO =
  "Operator review of provider-backed program facts. Every stored fact keeps its source, date, evidence class, and reviewer. Missing coach, playbook, roster, cost, safety, or lifestyle details stay unknown.";

export const FITMAP_RESEARCH_DISCLAIMER =
  "Do not scrape sites that forbid it. Do not invent missing program facts. Inferred style tags never become a positive Recruiting FitMap alignment.";

export const FITMAP_DIMENSION_LABELS = {
  athletic_proof: "Athletic proof",
  roster_position_opportunity: "Roster / position opportunity",
  coaching_staff_stability: "Coaching / staff stability",
  scheme_role_usage: "Scheme and role usage",
  academic_alignment: "Academic alignment",
  affordability: "Affordability",
  campus_lifestyle: "Campus / lifestyle",
  travel_distance: "Travel / distance",
  development_support: "Development and support",
  evidence_quality: "Evidence quality",
} as const;
