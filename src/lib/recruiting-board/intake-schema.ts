import { z } from "zod";

const BLOCKED_PII_PATTERNS = [
  /\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/,
  /\bparent\s*(email|phone|contact)\b/i,
  /\bhome\s*address\b/i,
  /\bmailing\s*address\b/i,
  /\bguardian\b/i,
  /\bdate\s*of\s*birth\b/i,
  /\bdob\b/i,
];

export const DESIRED_LEVEL_OPTIONS = [
  { value: "college_fbs", label: "Division I (FBS)" },
  { value: "college_fcs", label: "Division I (FCS)" },
  { value: "college_d2", label: "Division II" },
  { value: "college_d3", label: "Division III" },
  { value: "juco", label: "Junior college" },
  { value: "naia", label: "NAIA" },
  { value: "cccaa", label: "California community college" },
  { value: "flag", label: "Flag football" },
  { value: "semi_pro", label: "Semi-pro" },
  { value: "international", label: "International" },
] as const;

export const CURRENT_LEVEL_OPTIONS = [
  { value: "high_school", label: "High school" },
  { value: "juco", label: "Junior college" },
  { value: "college", label: "College or post-college" },
] as const;

export const FOOTBALL_TYPE_OPTIONS = [
  { value: "tackle", label: "Tackle football" },
  { value: "flag", label: "Flag football" },
  { value: "both", label: "Both" },
] as const;

export const URGENCY_OPTIONS = [
  { value: "low", label: "Low — exploring options" },
  { value: "medium", label: "Medium — active this season" },
  { value: "high", label: "High — need help soon" },
] as const;

export const US_STATE_OPTIONS = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA",
  "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD",
  "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ",
  "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC",
  "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
] as const;

function rejectPrivateFields(value: string, ctx: z.RefinementCtx, field: string) {
  for (const pattern of BLOCKED_PII_PATTERNS) {
    if (pattern.test(value)) {
      ctx.addIssue({
        code: "custom",
        message: `${field} cannot include private contact info, phone numbers, or addresses.`,
        path: [field],
      });
      return;
    }
  }
}

export const recruitingIntakeSchema = z
  .object({
    athleteNameOptional: z
      .string()
      .max(80, "Keep names short or leave blank.")
      .optional()
      .or(z.literal("")),
    position: z
      .string()
      .min(1, "Pick your main position.")
      .max(10, "Use a short position code like WR or OL."),
    gradYear: z
      .string()
      .regex(/^\d{4}$/, "Use a four-digit year like 2027."),
    currentLevel: z.enum(
      CURRENT_LEVEL_OPTIONS.map((o) => o.value) as [string, ...string[]],
    ),
    desiredLevels: z
      .array(z.string())
      .min(1, "Pick at least one level you want to reach."),
    statesRegions: z
      .array(z.string())
      .min(1, "Pick at least one state or region."),
    countryPreference: z.enum(["US", "INT"]),
    footballType: z.enum(
      FOOTBALL_TYPE_OPTIONS.map((o) => o.value) as [string, ...string[]],
    ),
    radiusMiles: z.coerce.number().int().min(0).max(3000).optional(),
    academicGpaOptional: z
      .string()
      .max(16, "Choose a GPA range or skip this question.")
      .optional()
      .or(z.literal("")),
    filmLinkOptional: z
      .string()
      .url("Film link must be a full web link (https://...).")
      .optional()
      .or(z.literal("")),
    profileLinkOptional: z
      .string()
      .url("Profile link must be a full web link (https://...).")
      .optional()
      .or(z.literal("")),
    urgency: z.enum(
      URGENCY_OPTIONS.map((o) => o.value) as [string, ...string[]],
    ),
    notes: z.string().max(500).optional().or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    const textFields: Array<[string, string | undefined]> = [
      ["notes", data.notes],
      ["athleteNameOptional", data.athleteNameOptional],
    ];
    for (const [field, value] of textFields) {
      if (value) rejectPrivateFields(value, ctx, field);
    }
  });

export type RecruitingIntakeFormValues = z.infer<typeof recruitingIntakeSchema>;

export function buildAthleteIdFromIntake(): string {
  const stamp = Date.now().toString(36);
  return `web-athlete-${stamp}`;
}

export function toRecruitingIntakeInput(
  values: RecruitingIntakeFormValues,
  athleteId: string,
) {
  return {
    athleteId,
    athleteNameOptional: values.athleteNameOptional || undefined,
    position: values.position.toUpperCase(),
    gradYear: values.gradYear,
    currentLevel: values.currentLevel,
    desiredLevels: values.desiredLevels,
    statesRegions: values.statesRegions,
    countryPreference: values.countryPreference,
    footballType: values.footballType,
    radiusMiles: values.radiusMiles,
    academicGpaOptional: values.academicGpaOptional || undefined,
    filmLinkOptional: values.filmLinkOptional || undefined,
    profileLinkOptional: values.profileLinkOptional || undefined,
    urgency: values.urgency,
    notes: values.notes || undefined,
  };
}
