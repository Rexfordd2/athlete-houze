import { z } from "zod";
import {
  CUSTOMER_SPORTS,
  CUSTOMER_SPORT_CODES,
  LEGACY_OTHER_SPORT,
  isCustomerSportCode,
  normalizeAdditionalSports,
  sportPositions,
  type CustomerSportCode,
  type StoredPrimarySport,
} from "@/lib/athlete-houze/customer-sports";

/** Presentation order for the canonical Athlete Houze Setup form. */
export const CANONICAL_SETUP_FIELD_ORDER = [
  "relationshipIntent",
  "classification",
  "primarySport",
  "additionalSports",
  "position",
  "gradYear",
  "state",
  "legalAcknowledged",
] as const;

export const CANONICAL_SETUP_ROUTE = "/dashboard/setup" as const;

/** Obsolete intake URLs — compatibility redirects only. */
export const OBSOLETE_INTAKE_PATHS = [
  "/onboarding",
  "/intake",
  "/setup",
  "/dashboard/onboarding",
  "/dashboard/intake",
  "/welcome",
  "/get-started",
  "/account/onboarding",
] as const;

export const RELATIONSHIP_INTENT_OPTIONS = [
  { value: "athlete_self", label: "I am the athlete" },
  { value: "parent_or_guardian", label: "I am the parent or guardian" },
] as const;

export const CLASSIFICATION_OPTIONS = [
  { value: "adult", label: "Adult athlete (18+)" },
  { value: "high_school", label: "High school athlete (13–17)" },
] as const;

export const PRIMARY_SPORT_OPTIONS = [
  ...CUSTOMER_SPORTS.map((sport) => ({ value: sport.code, label: sport.label })),
  { value: LEGACY_OTHER_SPORT, label: "Other sport" },
] as const;

export const US_STATE_OPTIONS = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA",
  "KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ",
  "NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT",
  "VA","WA","WV","WI","WY","DC",
] as const;

export const FOOTBALL_POSITION_OPTIONS = [
  { value: "QB", label: "QB" },
  { value: "RB", label: "RB" },
  { value: "FB", label: "FB" },
  { value: "WR", label: "WR" },
  { value: "TE", label: "TE" },
  { value: "OT", label: "OT" },
  { value: "IOL", label: "IOL" },
  { value: "OL", label: "OL" },
  { value: "DE", label: "DE" },
  { value: "DT", label: "DT" },
  { value: "DL", label: "DL" },
  { value: "EDGE", label: "EDGE" },
  { value: "LB", label: "LB" },
  { value: "ILB", label: "ILB" },
  { value: "OLB", label: "OLB" },
  { value: "CB", label: "CB" },
  { value: "S", label: "S" },
  { value: "FS", label: "FS" },
  { value: "SS", label: "SS" },
  { value: "NB", label: "NB" },
  { value: "K", label: "K" },
  { value: "P", label: "P" },
  { value: "LS", label: "LS" },
  { value: "ATH", label: "ATH" },
] as const;

export type RelationshipIntent = (typeof RELATIONSHIP_INTENT_OPTIONS)[number]["value"];
export type SetupClassification = (typeof CLASSIFICATION_OPTIONS)[number]["value"];
export type PrimarySport = StoredPrimarySport;
export type CanonicalSetupIntent = "save_profile" | "consent_update";

export type CanonicalSetupPrefill = {
  displayName: string;
  relationshipIntent: RelationshipIntent;
  classification: SetupClassification;
  /** Empty until the athlete chooses. An empty value is not football. */
  primarySport: PrimarySport | "";
  additionalSports: CustomerSportCode[];
  position: string | null;
  gradYear: number;
  state: string | null;
};

function emptyToNull(value: unknown): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

/** Optional Setup fields are never treated as incomplete when blank. */
export function isCanonicalOptionalFieldIncomplete(
  _field: "position" | "state",
  value: string | null | undefined,
): boolean {
  void value;
  return false;
}

/** Required canonical Setup fields only — optional position/state never count. */
export function isCanonicalProfileComplete(input: {
  classification?: string | null;
  primarySport?: string | null;
  gradYear?: number | null;
}): boolean {
  const classification =
    input.classification === "adult" || input.classification === "high_school";
  const sport =
    input.primarySport === LEGACY_OTHER_SPORT || isCustomerSportCode(input.primarySport);
  const year =
    typeof input.gradYear === "number" &&
    Number.isFinite(input.gradYear) &&
    input.gradYear >= 2000 &&
    input.gradYear <= 2040;
  return classification && sport && year;
}

export function positionsForSport(
  sport: PrimarySport | string,
): ReadonlyArray<{ value: string; label: string }> {
  if (sport === "football") return FOOTBALL_POSITION_OPTIONS;
  return sportPositions(sport);
}

const optionalPosition = z.preprocess(emptyToNull, z.union([z.null(), z.string().max(12)]));

const optionalState = z.preprocess(
  emptyToNull,
  z.union([
    z.null(),
    z
      .string()
      .regex(/^[A-Za-z]{2}$/, "Use a two-letter state code.")
      .transform((v) => v.toUpperCase()),
  ]),
);

const PRIMARY_SPORT_VALUES = [...CUSTOMER_SPORT_CODES, LEGACY_OTHER_SPORT] as [
  StoredPrimarySport,
  ...StoredPrimarySport[],
];

const canonicalProfileShape = {
  relationshipIntent: z.enum(["athlete_self", "parent_or_guardian"]),
  classification: z.enum(["adult", "high_school"]),
  primarySport: z.enum(PRIMARY_SPORT_VALUES),
  additionalSports: z
    .array(z.enum(CUSTOMER_SPORT_CODES))
    .max(CUSTOMER_SPORT_CODES.length - 1)
    .optional()
    .default([]),
  position: optionalPosition,
  gradYear: z.coerce.number().int().min(2000).max(2040),
  state: optionalState,
  guardianAcknowledged: z.boolean().optional().default(false),
  displayName: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => v || undefined),
};

function refineCanonicalProfile(
  data: {
    primarySport: string;
    position: string | null;
    additionalSports?: readonly string[];
  },
  ctx: z.RefinementCtx,
) {
  const additionalSports = data.additionalSports ?? [];
  if (
    data.position &&
    !positionsForSport(data.primarySport).some(
      (row) => row.value.toUpperCase() === data.position?.toUpperCase(),
    )
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["position"],
      message: "Choose a position for this sport.",
    });
  }
  if (additionalSports.some((code) => code === data.primarySport)) {
    ctx.addIssue({
      code: "custom",
      path: ["additionalSports"],
      message: "Additional sports cannot repeat the primary sport.",
    });
  }
  const normalized = normalizeAdditionalSports(data.primarySport, additionalSports);
  if (normalized.length !== additionalSports.length) {
    ctx.addIssue({
      code: "custom",
      path: ["additionalSports"],
      message: "Choose additional sports from the catalog.",
    });
  }
}

export const canonicalProfileFieldsSchema = z
  .object(canonicalProfileShape)
  .superRefine(refineCanonicalProfile);

export const canonicalSaveProfileSchema = canonicalProfileFieldsSchema
  .extend({
    intent: z.literal("save_profile"),
    legalAcknowledged: z.boolean().optional().default(false),
    addAthlete: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.addAthlete && data.relationshipIntent !== "parent_or_guardian") {
      ctx.addIssue({
        code: "custom",
        path: ["relationshipIntent"],
        message: "Only a parent or guardian can add another athlete.",
      });
    }
    if (data.relationshipIntent === "parent_or_guardian" && !data.displayName) {
      ctx.addIssue({
        code: "custom",
        path: ["displayName"],
        message: "Enter the athlete's name.",
      });
    }
  });

export const canonicalConsentUpdateSchema = z.object({
  intent: z.literal("consent_update"),
  legalAcknowledged: z.literal(true),
});

/**
 * Editing canonical identity after setup, from the Athlete Graph.
 *
 * The same field definitions and normalization as Setup, with two deliberate
 * differences:
 *
 * - `relationshipIntent` is absent. Editing a name or position must not double
 *   as a way to convert a guardian link into an `athlete_self` link; the
 *   server reads the relationship from the stored link instead.
 * - `athleteId` names the athlete the form was opened for, so a write cannot
 *   land on a different athlete after the active selection changes.
 */
export const canonicalIdentityUpdateSchema = z
  .object(canonicalProfileShape)
  .omit({ relationshipIntent: true, displayName: true })
  .extend({
    athleteId: z.string().uuid("Reopen this form and try again."),
    displayName: z
      .string()
      .trim()
      .min(1, "Enter the athlete's name.")
      .max(120, "Use 120 characters or fewer for the name."),
  })
  .superRefine(refineCanonicalProfile);

export type CanonicalIdentityUpdateInput = z.infer<
  typeof canonicalIdentityUpdateSchema
>;

export function validateCanonicalIdentityUpdate(raw: unknown) {
  return canonicalIdentityUpdateSchema.safeParse(raw);
}

export const canonicalSetupPayloadSchema = z.discriminatedUnion("intent", [
  canonicalSaveProfileSchema,
  canonicalConsentUpdateSchema,
]);

export type CanonicalSaveProfileInput = z.infer<typeof canonicalSaveProfileSchema>;
export type CanonicalConsentUpdateInput = z.infer<typeof canonicalConsentUpdateSchema>;
export type CanonicalSetupPayload = z.infer<typeof canonicalSetupPayloadSchema>;

export function normalizeCanonicalSetupInput(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const rec = { ...(raw as Record<string, unknown>) };
  if (rec.intent !== "save_profile" && rec.intent !== "consent_update") {
    rec.intent = "save_profile";
  }
  if (rec.position == null && rec.footballPosition != null) {
    rec.position = rec.footballPosition;
  }
  return rec;
}

export function validateCanonicalSetupPayload(raw: unknown) {
  return canonicalSetupPayloadSchema.safeParse(normalizeCanonicalSetupInput(raw));
}

export function setupValidationMessage(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue?.message?.trim() || "Check your profile details and try again.";
}

export function acknowledgementsMatchCurrentPolicies(input: {
  legalReady: boolean;
  acknowledgements: ReadonlyArray<{ documentType: string; version: string }>;
  currentPrivacyVersion: string;
  currentTermsVersion: string;
}): boolean {
  if (!input.legalReady) return true;
  const privacyOk = input.acknowledgements.some(
    (row) =>
      row.documentType === "privacy" &&
      row.version === input.currentPrivacyVersion,
  );
  const termsOk = input.acknowledgements.some(
    (row) =>
      row.documentType === "terms" && row.version === input.currentTermsVersion,
  );
  return privacyOk && termsOk;
}

/**
 * Adult/minor + guardian product safeguards (not a legal determination).
 */
export function evaluateCanonicalSetupSafeguards(input: {
  relationshipIntent: RelationshipIntent;
  classification: SetupClassification;
  guardianAcknowledged?: boolean;
}): { ok: true } | { ok: false; reason: string } {
  if (
    input.classification === "high_school" &&
    input.relationshipIntent === "athlete_self" &&
    !input.guardianAcknowledged
  ) {
    return {
      ok: false,
      reason:
        "High-school athletes need a parent/guardian path acknowledgment before creating a durable profile. Under-13 self-service is not available.",
    };
  }
  return { ok: true };
}

export type LegacyRecruitingIntakeLike = {
  athleteNameOptional?: string | null;
  position?: string | null;
  gradYear?: string | number | null;
  currentLevel?: string | null;
  statesRegions?: string[] | null;
  footballType?: string | null;
};

/**
 * Map recruiting-session intake onto the canonical Setup model.
 * Does not delete or rewrite the stored recruiting snapshot.
 */
export function mapLegacyIntakeToCanonical(
  intake: LegacyRecruitingIntakeLike | null | undefined,
  fallback?: Partial<CanonicalSetupPrefill>,
): CanonicalSetupPrefill {
  const yearRaw = intake?.gradYear;
  const year =
    typeof yearRaw === "number"
      ? yearRaw
      : Number.parseInt(String(yearRaw ?? "").trim(), 10);
  const current = new Date().getUTCFullYear();
  const gradYear =
    Number.isFinite(year) && year >= 2000 && year <= 2040 ? year : fallback?.gradYear ?? current + 1;

  const level = (intake?.currentLevel ?? "").trim().toLowerCase();
  const classification: SetupClassification =
    level === "high_school" ? "high_school" : "adult";

  const positionRaw = emptyToNull(intake?.position);
  const allowed = new Set<string>(FOOTBALL_POSITION_OPTIONS.map((p) => p.value));
  const positionCode = positionRaw ? positionRaw.toUpperCase() : null;
  const position =
    positionCode && allowed.has(positionCode)
      ? positionCode
      : positionCode
        ? positionCode.slice(0, 12)
        : fallback?.position ?? null;
  const fallbackSport =
    fallback?.primarySport === LEGACY_OTHER_SPORT || isCustomerSportCode(fallback?.primarySport)
      ? fallback.primarySport
      : "";
  const footballIntake = Boolean(intake?.footballType?.trim()) || Boolean(positionCode && allowed.has(positionCode));

  const stateRaw = intake?.statesRegions?.[0];
  const stateCode = emptyToNull(stateRaw)?.toUpperCase() ?? null;
  const state =
    stateCode && (US_STATE_OPTIONS as readonly string[]).includes(stateCode)
      ? stateCode
      : fallback?.state ?? null;

  return {
    displayName:
      emptyToNull(intake?.athleteNameOptional) || fallback?.displayName || "Athlete",
    relationshipIntent: fallback?.relationshipIntent ?? "athlete_self",
    classification: fallback?.classification ?? classification,
    primarySport: fallbackSport || (footballIntake ? "football" : ""),
    additionalSports: fallback?.additionalSports ?? [],
    position,
    gradYear,
    state,
  };
}

export const DEFAULT_CANONICAL_PREFILL: CanonicalSetupPrefill = {
  displayName: "",
  relationshipIntent: "athlete_self",
  classification: "adult",
  primarySport: "",
  additionalSports: [],
  position: null,
  gradYear: new Date().getUTCFullYear() + 1,
  state: null,
};
