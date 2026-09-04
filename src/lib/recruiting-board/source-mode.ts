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

export function isPublicMatcherMode(mode: OperatorSourceMode | null | undefined): boolean {
  return mode !== "external_engine";
}

export function sourceVerificationLabel(
  mode: OperatorSourceMode,
  status: string,
): string {
  const normalized = status.trim().replace(/_/g, " ");
  if (mode === "external_engine") {
    if (status === "verified_current") return "Stored source record: verified current";
    if (normalized) return `Stored source record: ${normalized}`;
    return "Stored source record";
  }
  if (status === "verified_current") {
    return "Public registry verification: current (not athlete or family confirmation)";
  }
  if (status === "needs_recheck" || status === "stale") {
    return "Public registry verification: needs recheck";
  }
  if (status === "fallback_only") {
    return "Public registry verification: fallback-only path";
  }
  if (normalized) return `Public registry verification: ${normalized}`;
  return "Public registry verification: not confirmed";
}

export function boardOrderLabel(mode: OperatorSourceMode): string {
  return mode === "external_engine" ? "Stored board order" : "Board order";
}

export function sourceRecordEvidenceLine(
  mode: OperatorSourceMode,
  status: string,
): string {
  if (mode === "external_engine") {
    return status === "verified_current"
      ? "Stored source record marked verified current."
      : "Stored source record is on this board.";
  }
  return status === "verified_current"
    ? "Public-source matcher stored a current public-registry verification. That is not athlete or family confirmation."
    : "Public-source matcher stored this program from the public registry.";
}
