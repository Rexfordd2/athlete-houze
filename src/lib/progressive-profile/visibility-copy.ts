import type { GraphVisibility } from "./types";

/** Plain-language visibility explanations — never claim public by default. */
export function whoCanSeeCopy(visibility: GraphVisibility): string {
  switch (visibility) {
    case "athlete_private":
      return "Only you (and operators in break-glass tooling).";
    case "athlete_and_guardian":
      return "You and a linked parent/guardian. Not coaches by default. Not public.";
    case "support_team":
      return "You and your support team (linked parent/guardian, trainer, or operator). Not public unless you later publish passport-safe proof.";
    case "coach_relevant":
      return "You and a linked coach (coach-relevant scope). Not public until approved for passport.";
    case "share_safe_passport":
      return "Only content explicitly approved for passport/share surfaces.";
    case "operator_only":
      return "Internal operators only.";
  }
}

export function requirementLabel(
  requirement: "optional" | "required_for_action" | "required",
): string {
  switch (requirement) {
    case "optional":
      return "Optional";
    case "required_for_action":
      return "Needed for this action";
    case "required":
      return "Required to continue";
  }
}

export function effortLabel(minutes: number): string {
  if (minutes <= 0.5) return "About 30 seconds";
  if (minutes <= 1) return "About 1 minute";
  if (minutes === Math.floor(minutes)) return `About ${minutes} minutes`;
  return `About ${minutes} minutes`;
}
