import {
  CURRENT_LEVEL_OPTIONS,
  DESIRED_LEVEL_OPTIONS,
  FOOTBALL_TYPE_OPTIONS,
  recruitingIntakeSchema,
  type RecruitingIntakeFormValues,
  URGENCY_OPTIONS,
  US_STATE_OPTIONS,
} from "./intake-schema";

export const WIZARD_TOTAL_STEPS = 5;

export const WIZARD_STEP_TITLES = [
  "Who are you as an athlete?",
  "Where do you want to play?",
  "Show your proof",
  "What kind of fit do you want?",
  "Review and build",
] as const;

const STEP_FIELDS: Record<number, (keyof RecruitingIntakeFormValues)[]> = {
  1: ["footballType", "position", "gradYear", "currentLevel"],
  2: ["desiredLevels", "statesRegions", "countryPreference", "radiusMiles"],
  3: ["filmLinkOptional", "profileLinkOptional", "academicGpaOptional"],
  4: ["urgency", "notes"],
  5: [],
};

/** Client wizard state — radius is a string while editing. */
export type RecruitingIntakeWizardState = Omit<
  RecruitingIntakeFormValues,
  "radiusMiles"
> & {
  radiusMiles: string;
};

export const RECRUITING_INTAKE_DEFAULTS: RecruitingIntakeWizardState = {
  athleteNameOptional: "",
  position: "",
  gradYear: "",
  currentLevel: "high_school",
  desiredLevels: [],
  statesRegions: [],
  countryPreference: "US",
  footballType: "tackle",
  radiusMiles: "",
  academicGpaOptional: "",
  filmLinkOptional: "",
  profileLinkOptional: "",
  urgency: "medium",
  notes: "",
};

export function labelForOption<T extends { value: string; label: string }>(
  options: readonly T[],
  value: string,
): string {
  return options.find((o) => o.value === value)?.label ?? value;
}

export function labelsForValues<T extends { value: string; label: string }>(
  options: readonly T[],
  values: string[],
): string[] {
  return values.map((v) => labelForOption(options, v));
}

export {
  CURRENT_LEVEL_OPTIONS,
  DESIRED_LEVEL_OPTIONS,
  FOOTBALL_TYPE_OPTIONS,
  URGENCY_OPTIONS,
  US_STATE_OPTIONS,
};

export function getWizardStepFieldErrors(
  step: number,
  values: RecruitingIntakeWizardState,
): Partial<Record<keyof RecruitingIntakeWizardState, string>> {
  const result = recruitingIntakeSchema.safeParse(normalizeIntakeForValidation(values));
  if (result.success) {
    return {};
  }

  const allowed = new Set(STEP_FIELDS[step] ?? []);
  const errors: Partial<Record<keyof RecruitingIntakeWizardState, string>> = {};

  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (typeof field !== "string" || !allowed.has(field as keyof RecruitingIntakeFormValues)) {
      continue;
    }
    const key = field as keyof RecruitingIntakeWizardState;
    if (!errors[key]) {
      errors[key] = issue.message;
    }
  }

  return errors;
}

export function validateWizardStep(
  step: number,
  values: RecruitingIntakeWizardState,
): boolean {
  return Object.keys(getWizardStepFieldErrors(step, values)).length === 0;
}

function normalizeIntakeForValidation(
  values: RecruitingIntakeWizardState,
): RecruitingIntakeFormValues {
  return {
    ...values,
    radiusMiles: normalizeRadiusMiles(values.radiusMiles),
  };
}

function normalizeRadiusMiles(radius: string | number | undefined): number | undefined {
  if (radius === undefined || radius === null) {
    return undefined;
  }
  if (typeof radius === "string") {
    const trimmed = radius.trim();
    if (!trimmed) return undefined;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return radius;
}

/** Payload shape expected by POST /api/recruiting-board/build */
export function buildRecruitingBoardPayload(values: RecruitingIntakeWizardState) {
  const radiusMiles = normalizeRadiusMiles(values.radiusMiles);

  return {
    athleteNameOptional: values.athleteNameOptional ?? "",
    position: values.position,
    gradYear: values.gradYear,
    currentLevel: values.currentLevel,
    desiredLevels: values.desiredLevels,
    statesRegions: values.statesRegions,
    countryPreference: values.countryPreference,
    footballType: values.footballType,
    radiusMiles,
    academicGpaOptional: values.academicGpaOptional ?? "",
    filmLinkOptional: values.filmLinkOptional ?? "",
    profileLinkOptional: values.profileLinkOptional ?? "",
    urgency: values.urgency,
    notes: values.notes ?? "",
  };
}

export function validateFullIntake(values: RecruitingIntakeWizardState) {
  return recruitingIntakeSchema.safeParse(normalizeIntakeForValidation(values));
}
