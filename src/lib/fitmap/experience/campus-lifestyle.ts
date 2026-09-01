import type { FitMapEvaluationSnapshot, FitMapFactorResult } from "../engine/types";
import type { FitMapPreferenceInput } from "../engine/types";

export const CAMPUS_LIFESTYLE_FIELDS = [
  "distance_travel_burden",
  "city_context",
  "student_population",
  "weather_climate",
  "regional_cost",
  "housing_meals",
  "transport_airport",
  "campus_safety",
  "available_majors",
  "graduation_retention",
  "academic_support",
  "athletic_training",
  "mental_health_nutrition",
  "recreation_community",
  "faith_culture",
  "lifestyle_dealbreakers",
] as const;

export type CampusLifestyleFieldId = (typeof CAMPUS_LIFESTYLE_FIELDS)[number];

export interface CampusLifestyleRow {
  id: CampusLifestyleFieldId;
  label: string;
  value: string;
  stored: boolean;
  methodology?: string;
  verifyDuringVisit: string;
}

export const CAMPUS_SAFETY_METHODOLOGY =
  "Campus safety numbers, when present, come from a named Department of Education or official school source and a data year. They are not a safety grade and not a reason to skip a visit.";

export const VISIT_VERIFY_QUESTIONS = [
  "How long is a typical family trip, including airport or driving time?",
  "Does the campus feel urban, suburban, or rural in person?",
  "Where do first-year athletes live, and what does a meal plan actually cover?",
  "What official majors and academic-support hours apply to this position group?",
  "Ask for current campus-safety context and how the school reports it.",
  "Confirm athletic training, sports medicine, and mental-health access with staff.",
  "Walk the recreation and community options your family named as dealbreakers.",
] as const;

const UNKNOWN = "Not stored. Unknown until an official source is recorded.";

function factorFor(
  snapshot: FitMapEvaluationSnapshot | null | undefined,
  dimension: FitMapFactorResult["dimension"],
): FitMapFactorResult | null {
  return snapshot?.factors.find((row) => row.dimension === dimension) ?? null;
}

function storedOrUnknown(value: string | null | undefined, fallback = UNKNOWN): {
  value: string;
  stored: boolean;
} {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return { value: fallback, stored: false };
  return { value: trimmed, stored: true };
}

export function buildCampusLifestyleRows(input: {
  snapshot?: FitMapEvaluationSnapshot | null;
  preferences?: FitMapPreferenceInput | null;
  schoolCity?: string | null;
  schoolState?: string | null;
  locationLabel?: string | null;
}): CampusLifestyleRow[] {
  const travel = factorFor(input.snapshot, "travel_distance");
  const campus = factorFor(input.snapshot, "campus_lifestyle");
  const cost = factorFor(input.snapshot, "affordability");
  const academic = factorFor(input.snapshot, "academic_alignment");
  const development = factorFor(input.snapshot, "development_support");
  const prefs = input.preferences;
  const location = storedOrUnknown(
    [input.locationLabel, input.schoolCity, input.schoolState].filter(Boolean).join(", "),
  );

  const dealbreakers = (prefs?.hardConstraints ?? [])
    .map((row) => `${row.field} ${row.op} ${row.values.join(", ")}`)
    .filter(Boolean);

  return [
    {
      id: "distance_travel_burden",
      label: "Distance and family travel burden",
      value: travel?.explanation ?? UNKNOWN,
      stored: Boolean(travel && travel.status !== "unknown"),
      verifyDuringVisit: VISIT_VERIFY_QUESTIONS[0],
    },
    {
      id: "city_context",
      label: "Urban / suburban / rural context",
      ...storedOrUnknown(prefs?.cityType ?? null),
      verifyDuringVisit: VISIT_VERIFY_QUESTIONS[1],
    },
    {
      id: "student_population",
      label: "Student population and campus size",
      ...storedOrUnknown(prefs?.campusSize ? `Athlete preference: ${prefs.campusSize}` : null),
      verifyDuringVisit: "Confirm published enrollment and how large campus feels on a weekday.",
    },
    {
      id: "weather_climate",
      label: "Weather and climate",
      ...storedOrUnknown(prefs?.climate ?? campus?.explanation ?? null),
      verifyDuringVisit: "Ask what a typical season looks like for training and family visits.",
    },
    {
      id: "regional_cost",
      label: "Regional cost differences",
      value: cost?.explanation ?? UNKNOWN,
      stored: Boolean(cost && cost.status !== "unknown"),
      verifyDuringVisit: "Compare official cost of attendance with your family’s budget worksheet.",
    },
    {
      id: "housing_meals",
      label: "Housing and meals",
      value: UNKNOWN,
      stored: false,
      verifyDuringVisit: VISIT_VERIFY_QUESTIONS[2],
    },
    {
      id: "transport_airport",
      label: "Transportation and nearby airport access",
      value: UNKNOWN,
      stored: false,
      verifyDuringVisit: "Map the nearest airport and ground transport before booking a visit.",
    },
    {
      id: "campus_safety",
      label: "Campus safety data",
      value: UNKNOWN,
      stored: false,
      methodology: CAMPUS_SAFETY_METHODOLOGY,
      verifyDuringVisit: VISIT_VERIFY_QUESTIONS[4],
    },
    {
      id: "available_majors",
      label: "Available majors",
      value: academic?.explanation ?? UNKNOWN,
      stored: Boolean(prefs?.intendedMajors.length),
      verifyDuringVisit: VISIT_VERIFY_QUESTIONS[3],
    },
    {
      id: "graduation_retention",
      label: "Graduation and retention",
      value: UNKNOWN,
      stored: false,
      verifyDuringVisit: "Ask for the official graduation and retention figures for this class year.",
    },
    {
      id: "academic_support",
      label: "Academic support",
      value: UNKNOWN,
      stored: false,
      verifyDuringVisit: VISIT_VERIFY_QUESTIONS[3],
    },
    {
      id: "athletic_training",
      label: "Athletic training and sports medicine",
      value: development?.explanation ?? UNKNOWN,
      stored: Boolean(development && development.status !== "unknown"),
      verifyDuringVisit: VISIT_VERIFY_QUESTIONS[5],
    },
    {
      id: "mental_health_nutrition",
      label: "Mental-health and nutrition support",
      value: UNKNOWN,
      stored: false,
      verifyDuringVisit: "Only record support that staff can point to on an official page.",
    },
    {
      id: "recreation_community",
      label: "Recreation and community options",
      value: location.stored ? `Location note: ${location.value}` : UNKNOWN,
      stored: location.stored,
      verifyDuringVisit: VISIT_VERIFY_QUESTIONS[6],
    },
    {
      id: "faith_culture",
      label: "Faith / cultural preferences",
      ...storedOrUnknown(
        prefs?.faithCulturePreferences.length
          ? prefs.faithCulturePreferences.join(", ")
          : null,
      ),
      verifyDuringVisit: "Confirm campus faith and culture options match what your family selected.",
    },
    {
      id: "lifestyle_dealbreakers",
      label: "Family-defined lifestyle dealbreakers",
      ...storedOrUnknown(dealbreakers.length ? dealbreakers.join("; ") : null),
      verifyDuringVisit: "Walk each dealbreaker on campus before treating it as resolved.",
    },
  ];
}
