/**
 * A–F scouting grades and green / yellow / red status colors.
 * Mapped deterministically from public preview fit scores — never invents talent.
 */

import type { PublicPreviewFitTier } from "@/lib/recruiting-board/public-preview-match";
import type { ScoutingGrade, StatusColor } from "./types";

export function scoutingGradeFromFitScore(fitScore: number): ScoutingGrade {
  if (fitScore >= 90) return "A";
  if (fitScore >= 80) return "B";
  if (fitScore >= 70) return "C";
  if (fitScore >= 60) return "D";
  return "F";
}

export function statusColorFromGrade(grade: ScoutingGrade): StatusColor {
  if (grade === "A" || grade === "B") return "green";
  if (grade === "C" || grade === "D") return "yellow";
  return "red";
}

export function statusColorFromFitTier(tier: PublicPreviewFitTier): StatusColor {
  switch (tier) {
    case "strong_match":
      return "green";
    case "solid_match":
      return "yellow";
    case "exploratory_match":
      return "red";
  }
}

export function gradeLabel(grade: ScoutingGrade): string {
  return `Scouting grade ${grade}`;
}

export function statusColorLabel(color: StatusColor): string {
  switch (color) {
    case "green":
      return "Green";
    case "yellow":
      return "Yellow";
    case "red":
      return "Red";
  }
}
