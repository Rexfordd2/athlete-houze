export type FilmStatus =
  | "no-film"
  | "raw-clips"
  | "highlight-ready"
  | "full-game-ready";

export type TrainingConsistency = "low" | "building" | "consistent";

export type SocialContentConsistency =
  | "none"
  | "inconsistent"
  | "weekly"
  | "strong";

export type RecruitingActivity =
  | "none"
  | "made-list"
  | "emailed-coaches"
  | "getting-replies";

export type ParentCoachSupport =
  | "unknown"
  | "parent-only"
  | "coach-only"
  | "both";

export type TargetLevel =
  | "FBS"
  | "FCS"
  | "DII"
  | "DIII"
  | "NAIA"
  | "JUCO"
  | "Unsure";

export interface DemoAthleteInput {
  athleteName?: string;
  sport: string;
  position: string;
  graduationYear: number;
  height?: string;
  weight?: string;
  gpa?: number;
  primaryGoal: string;
  currentFilmStatus: FilmStatus;
  trainingConsistency: TrainingConsistency;
  socialContentConsistency: SocialContentConsistency;
  recruitingActivity: RecruitingActivity;
  parentCoachSupport: ParentCoachSupport;
  region?: string;
  targetLevel: TargetLevel;
}

export const EMPTY_DEMO_ATHLETE_INPUT: DemoAthleteInput = {
  athleteName: "",
  sport: "football",
  position: "",
  graduationYear: new Date().getFullYear() + 2,
  height: "",
  weight: "",
  gpa: undefined,
  primaryGoal: "",
  currentFilmStatus: "no-film",
  trainingConsistency: "low",
  socialContentConsistency: "none",
  recruitingActivity: "none",
  parentCoachSupport: "unknown",
  region: "",
  targetLevel: "Unsure",
};

export const SAMPLE_DEMO_ATHLETE_INPUT: DemoAthleteInput = {
  athleteName: "Demo Athlete",
  sport: "football",
  position: "Wide Receiver",
  graduationYear: 2027,
  height: "5'11\"",
  weight: "175",
  gpa: 3.4,
  primaryGoal: "Build recruiting proof and start fit-focused outreach",
  currentFilmStatus: "raw-clips",
  trainingConsistency: "building",
  socialContentConsistency: "inconsistent",
  recruitingActivity: "made-list",
  parentCoachSupport: "both",
  region: "TX",
  targetLevel: "FCS",
};

export function getAthleteDisplayName(input: DemoAthleteInput): string {
  const trimmed = input.athleteName?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : "Your athlete";
}

export function hasMinimumInput(input: DemoAthleteInput): boolean {
  return input.position.trim().length > 0 && input.primaryGoal.trim().length > 0;
}

export function clearDemoAthleteInput(): DemoAthleteInput {
  return { ...EMPTY_DEMO_ATHLETE_INPUT };
}

export function cloneDemoAthleteInput(input: DemoAthleteInput): DemoAthleteInput {
  return { ...input };
}
