export const OPERATOR_SOURCE_MODES = [
  "public_matcher",
  "external_engine",
  "completed_empty",
  "failed",
] as const;

export type OperatorSourceMode = (typeof OPERATOR_SOURCE_MODES)[number];

export const PUBLIC_MATCHER_USER_LABEL = "public-source matcher";
export const PUBLIC_MATCHER_DATA_SOURCE_LABEL =
  "Public college matcher — official athletics sources, re-checked before release";

export function operatorSourceModeForBuild(input: {
  ownedAthlete: boolean;
  engineUsed: boolean;
  status: string;
  targetCount: number;
}): OperatorSourceMode {
  if (input.status === "failed") return "failed";
  if (input.status === "completed_empty" || input.targetCount === 0) return "completed_empty";
  if (input.ownedAthlete && input.engineUsed) return "external_engine";
  return "public_matcher";
}

export function userFacingSourceCopy(mode: OperatorSourceMode): string {
  switch (mode) {
    case "external_engine":
      return "Personalized board from stored program records";
    case "completed_empty":
      return "Public-source matcher — no qualifying football programs";
    case "failed":
      return "Build could not finish";
    default:
      return PUBLIC_MATCHER_USER_LABEL;
  }
}
