import type { AthleteGraphDomain } from "@/db/schema/athlete-graph";

/**
 * Self-reportable graph fields and the attribute definitions they map onto.
 *
 * Identity that already lives on `athletes` (name, sport, primary position,
 * class year, home state) is edited through GraphIdentityForm. These fields
 * add progressive evidence — academics, testing, film, voice — without a
 * second athlete profile.
 *
 * @see https://nextjs.org/docs/messages/invalid-use-server-value
 */

type NumberField = {
  kind: "number";
  unit: string;
  min: number;
  max: number;
};

type OrdinalField = {
  kind: "ordinal";
  unit: null;
  options: readonly string[];
};

type TextField = {
  kind: "text" | "url";
  unit: null;
  maxLength: number;
};

type GraphSelfReportedFieldBase = {
  id: string;
  label: string;
  domain: AthleteGraphDomain;
  attributeKey: string;
  group: "identity" | "academics" | "measurements" | "film" | "voice";
  placeholder?: string;
};

export type GraphSelfReportedField = GraphSelfReportedFieldBase &
  (NumberField | OrdinalField | TextField);

export const GRAPH_SELF_REPORTED_FIELDS = [
  {
    id: "height_in",
    label: "Height",
    domain: "physical_capacity" as AthleteGraphDomain,
    attributeKey: "height_in",
    kind: "number" as const,
    unit: "in",
    min: 48,
    max: 90,
    group: "measurements" as const,
  },
  {
    id: "weight_lb",
    label: "Weight",
    domain: "physical_capacity" as AthleteGraphDomain,
    attributeKey: "weight_lb",
    kind: "number" as const,
    unit: "lb",
    min: 80,
    max: 420,
    group: "measurements" as const,
  },
  {
    id: "forty_yard_s",
    label: "40-yard time",
    domain: "physical_capacity" as AthleteGraphDomain,
    attributeKey: "forty_yard_s",
    kind: "number" as const,
    unit: "s",
    min: 4.0,
    max: 8.0,
    group: "measurements" as const,
    placeholder: "Include timing method in notes (laser or hand)",
  },
  {
    id: "vertical_jump_in",
    label: "Vertical jump",
    domain: "physical_capacity" as AthleteGraphDomain,
    attributeKey: "vertical_jump_in",
    kind: "number" as const,
    unit: "in",
    min: 10,
    max: 50,
    group: "measurements" as const,
  },
  {
    id: "gpa_band",
    label: "GPA band",
    domain: "academic_life_stability" as AthleteGraphDomain,
    attributeKey: "gpa_band",
    kind: "ordinal" as const,
    unit: null,
    options: ["below_2.5", "2.5_2.9", "3.0_3.4", "3.5_plus"],
    group: "academics" as const,
  },
  {
    id: "gpa_value",
    label: "GPA value",
    domain: "academic_life_stability" as AthleteGraphDomain,
    attributeKey: "gpa_value",
    kind: "number" as const,
    unit: "gpa",
    min: 0,
    max: 5,
    group: "academics" as const,
  },
  {
    id: "gpa_scale",
    label: "GPA scale",
    domain: "academic_life_stability" as AthleteGraphDomain,
    attributeKey: "gpa_scale",
    kind: "ordinal" as const,
    unit: null,
    options: ["4.0", "5.0", "100"],
    group: "academics" as const,
  },
  {
    id: "gpa_weighting",
    label: "GPA weighting",
    domain: "academic_life_stability" as AthleteGraphDomain,
    attributeKey: "gpa_weighting",
    kind: "ordinal" as const,
    unit: null,
    options: ["unweighted", "weighted"],
    group: "academics" as const,
  },
  {
    id: "academic_interests",
    label: "Academic interests",
    domain: "academic_life_stability" as AthleteGraphDomain,
    attributeKey: "academic_interests",
    kind: "text" as const,
    unit: null,
    maxLength: 400,
    group: "academics" as const,
    placeholder: "Subjects or intended majors, not an admissions claim",
  },
  {
    id: "secondary_position",
    label: "Secondary position",
    domain: "opportunity_identity" as AthleteGraphDomain,
    attributeKey: "secondary_position",
    kind: "text" as const,
    unit: null,
    maxLength: 40,
    group: "identity" as const,
  },
  {
    id: "current_school_team",
    label: "Current school or team",
    domain: "opportunity_identity" as AthleteGraphDomain,
    attributeKey: "current_school_team",
    kind: "text" as const,
    unit: null,
    maxLength: 160,
    group: "identity" as const,
  },
  {
    id: "competition_level",
    label: "Competition level",
    domain: "opportunity_identity" as AthleteGraphDomain,
    attributeKey: "competition_level",
    kind: "ordinal" as const,
    unit: null,
    options: ["youth", "hs_freshman", "hs_jv", "hs_varsity", "juco", "college", "other"],
    group: "identity" as const,
  },
  {
    id: "film_url",
    label: "Highlight or full-game film",
    domain: "opportunity_identity" as AthleteGraphDomain,
    attributeKey: "film_url",
    kind: "url" as const,
    unit: null,
    maxLength: 500,
    group: "film" as const,
    placeholder: "https://…",
  },
  {
    id: "award_name",
    label: "Award or accomplishment",
    domain: "opportunity_identity" as AthleteGraphDomain,
    attributeKey: "award_name",
    kind: "text" as const,
    unit: null,
    maxLength: 200,
    group: "film" as const,
    placeholder: "Award name, issuer, and year — athlete-reported until verified",
  },
  {
    id: "competition_stat",
    label: "Competition statistic",
    domain: "sport_skill_iq" as AthleteGraphDomain,
    attributeKey: "competition_stat",
    kind: "text" as const,
    unit: null,
    maxLength: 240,
    group: "measurements" as const,
    placeholder: "Season, team/level, sample size, metric, value, unit, source",
  },
  {
    id: "athlete_strength",
    label: "Stated strength",
    domain: "mindset_behavior" as AthleteGraphDomain,
    attributeKey: "athlete_strength",
    kind: "text" as const,
    unit: null,
    maxLength: 240,
    group: "voice" as const,
    placeholder: "Your words. Tie it to evidence in notes when you can.",
  },
  {
    id: "development_goal",
    label: "Development goal",
    domain: "mindset_behavior" as AthleteGraphDomain,
    attributeKey: "development_goal",
    kind: "text" as const,
    unit: null,
    maxLength: 240,
    group: "voice" as const,
    placeholder: "Labeled as a goal, not a current verified ability",
  },
] as const satisfies readonly GraphSelfReportedField[];

export type GraphSelfReportedFieldId = (typeof GRAPH_SELF_REPORTED_FIELDS)[number]["id"];

export const GPA_BAND_LABELS: Record<string, string> = {
  "below_2.5": "Below 2.5",
  "2.5_2.9": "2.5 – 2.9",
  "3.0_3.4": "3.0 – 3.4",
  "3.5_plus": "3.5 or higher",
};

export const GRAPH_ORDINAL_LABELS: Record<string, string> = {
  ...GPA_BAND_LABELS,
  "4.0": "4.0 scale",
  "5.0": "5.0 scale",
  "100": "100-point scale",
  unweighted: "Unweighted",
  weighted: "Weighted",
  youth: "Youth",
  hs_freshman: "High school freshman",
  hs_jv: "High school JV",
  hs_varsity: "High school varsity",
  juco: "Junior college",
  college: "College",
  other: "Other",
};

export function findGraphSelfReportedField(
  fieldId: string,
): GraphSelfReportedField | undefined {
  return GRAPH_SELF_REPORTED_FIELDS.find((field) => field.id === fieldId);
}
