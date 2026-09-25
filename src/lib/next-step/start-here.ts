/**
 * Start Here: a presentation of the existing next step, not a second decision.
 *
 * `decideNextStep` already chooses the one step. This file only says which of
 * three plain-language stages that chosen step belongs to, so a first-time
 * athlete can see where they are and what comes after. Nothing here picks,
 * reorders, or suppresses a step — the stage is read off the step's stable id.
 *
 * Client-safe: types and pure functions only.
 */
import type { NextStep, NextStepModel } from "./types";

export const START_HERE_STAGE_IDS = ["athlete_graph", "proof", "plan"] as const;

export type StartHereStageId = (typeof START_HERE_STAGE_IDS)[number];

export interface StartHereStage {
  id: StartHereStageId;
  title: string;
  summary: string;
  /** What the athlete should expect once this stage is finished. */
  afterThis: string;
}

export const START_HERE_STAGES: readonly StartHereStage[] = [
  {
    id: "athlete_graph",
    title: "Build your Athlete Graph",
    summary:
      "Your position, class, level, and the regions you want to play in — the record every other tool reads.",
    afterThis:
      "Step 2 starts: your school board shows which proof to add for the programs on it.",
  },
  {
    id: "proof",
    title: "Add and verify your proof",
    summary:
      "Film, profile links, and school sources checked so coaches see something they can trust.",
    afterThis:
      "Next, you build your recruiting action plan: personal messages you send yourself, and follow-ups.",
  },
  {
    id: "plan",
    title: "Build your recruiting action plan",
    summary:
      "Personalized messages you send yourself, follow-ups, and weekly work. Nothing is sent for you.",
    afterThis:
      "Home keeps showing the one next action each week. Come back here whenever you finish one.",
  },
];

/** Recruiting action keys, from `decideRecruitingNextAction`, by stage. */
const RECRUITING_STAGE: Readonly<Record<string, StartHereStageId>> = {
  incomplete_profile: "athlete_graph",
  board_not_built: "athlete_graph",
  build_running: "athlete_graph",
  build_failed: "athlete_graph",
  board_empty: "athlete_graph",
  no_safe_targets: "proof",
  sources_need_verification: "proof",
  shortlist_missing: "proof",
  proof_gap: "proof",
  drafts_locked: "proof",
  draft_requires_personalization: "plan",
  first_outreach_ready: "plan",
  follow_up_due: "plan",
  continue_outreach_wave: "plan",
  review_top_programs: "plan",
};

/**
 * Deterministic "Done when" for the recruiting steps a first-time athlete
 * meets, written to follow the card's "Done when:" label. Other steps keep
 * the card's existing wording.
 */
const RECRUITING_DONE_WHEN: Readonly<Record<string, string>> = {
  incomplete_profile:
    "Your position, graduation year, current level, target levels, regions, and football type are saved.",
  board_not_built:
    "Your school board finishes building and shows your target programs.",
  build_running: "The build status shows your board is complete.",
  build_failed: "A board build finishes without an error.",
  board_empty: "A rebuilt board shows at least one matching program.",
  sources_need_verification:
    "The school sources on your board are marked verified.",
};

/** Where "after this" differs from the stage default. */
const RECRUITING_AFTER_THIS: Readonly<Record<string, string>> = {
  incomplete_profile:
    "Athlete Houze builds your school board from these answers. Then Step 2 shows which proof to add.",
};

function recruitingKey(step: NextStep): string | null {
  return step.id.startsWith("recruiting:")
    ? step.id.slice("recruiting:".length)
    : null;
}

/**
 * The stage the chosen step belongs to, or null when the step is a load
 * failure — a stage cannot be claimed for data that did not load.
 */
export function startHereStageFor(step: NextStep | null): StartHereStageId | null {
  if (!step || step.tier === "unavailable") return null;
  const key = recruitingKey(step);
  if (key) return RECRUITING_STAGE[key] ?? "plan";
  // Proof Sprint obligations and saved Autopilot work come after the board.
  return "plan";
}

export function startHereStage(id: StartHereStageId): StartHereStage {
  return START_HERE_STAGES.find((stage) => stage.id === id)!;
}

export function startHereDoneWhen(step: NextStep): string | null {
  const key = recruitingKey(step);
  return key ? (RECRUITING_DONE_WHEN[key] ?? null) : null;
}

/** What the athlete should expect once the chosen step is finished. */
export function startHereAfterThis(
  step: NextStep,
  stage: StartHereStageId,
): string {
  const key = recruitingKey(step);
  return (key ? RECRUITING_AFTER_THIS[key] : undefined) ?? startHereStage(stage).afterThis;
}

export type StartHereView = {
  /** True when the athlete has not started: no board, no saved actions, nothing waiting. */
  firstRun: boolean;
  currentStage: StartHereStageId;
  stages: ReadonlyArray<
    /*
     * "earlier", not "done": a later step can be chosen while earlier work is
     * still open (saved Autopilot work outranks a non-blocking proof gap), so
     * the path never claims an earlier stage is finished.
     */
    StartHereStage & { state: "earlier" | "current" | "upcoming" }
  >;
};

/**
 * Build the Start Here view from the loaded next step.
 *
 * `hasBoardSession` and `savedActionCount` are facts `loadNextStep` already
 * read; they only decide the heading ("Start here" versus "Your path").
 */
export function buildStartHereView(input: {
  model: NextStepModel;
  hasBoardSession: boolean;
  savedActionCount: number;
}): StartHereView | null {
  const current = startHereStageFor(input.model.step);
  if (!current) return null;
  const currentIndex = START_HERE_STAGE_IDS.indexOf(current);
  return {
    firstRun:
      current === "athlete_graph" &&
      !input.hasBoardSession &&
      input.savedActionCount === 0 &&
      input.model.awaiting.length === 0,
    currentStage: current,
    stages: START_HERE_STAGES.map((stage, index) => ({
      ...stage,
      state:
        index < currentIndex ? "earlier" : index === currentIndex ? "current" : "upcoming",
    })),
  };
}
