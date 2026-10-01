import { z } from "zod";
import {
  athleteDataVisibilities,
  athleteGraphDomains,
  observationSources,
  observationValueTypes,
  type AthleteDataVisibility,
  type AthleteGraphDomain,
  type ObservationSource,
  type ObservationValueType,
} from "@/db/schema/athlete-graph";

/** Non-clinical language only — reject medical diagnosis-style phrasing. */
const MEDICAL_DIAGNOSIS_PATTERN =
  /\b(diagnos(?:is|ed)|mri\b|acl\s*tear|concussion\s*protocol|prescrib(?:e|ed)|clinical\s*diagnosis|medical\s*condition)\b/i;

export const observationInputSchema = z
  .object({
    athleteId: z.string().uuid(),
    domain: z.enum(athleteGraphDomains),
    attributeDefinitionId: z.string().uuid(),
    attributeKey: z.string().min(1).optional(),
    valueType: z.enum(observationValueTypes),
    valueNumber: z.number().finite().optional().nullable(),
    valueText: z.string().max(4000).optional().nullable(),
    valueBoolean: z.boolean().optional().nullable(),
    valueOrdinal: z.number().int().optional().nullable(),
    valueJson: z.record(z.string(), z.unknown()).optional().nullable(),
    unit: z.string().max(32).optional().nullable(),
    observedAt: z.coerce.date(),
    source: z.enum(observationSources),
    sourceSystem: z.string().max(120).optional().nullable(),
    recordedByUserId: z.string().uuid().optional().nullable(),
    recordedByLabel: z.string().max(200).optional().nullable(),
    evidenceId: z.string().uuid().optional().nullable(),
    confidenceScore: z.number().min(0).max(1).optional().nullable(),
    interpretation: z.string().max(4000).optional().nullable(),
    recommendedAction: z.string().max(2000).optional().nullable(),
    actionOwner: z.string().max(200).optional().nullable(),
    actionOwnerUserId: z.string().uuid().optional().nullable(),
    recommendedAutopilotActionId: z.string().uuid().optional().nullable(),
    reviewAt: z.coerce.date().optional().nullable(),
    visibility: z.enum(athleteDataVisibilities),
    notes: z.string().max(4000).optional().nullable(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((data, ctx) => {
    const texts = [
      data.valueText,
      data.interpretation,
      data.recommendedAction,
      data.notes,
    ];
    for (const text of texts) {
      if (text && MEDICAL_DIAGNOSIS_PATTERN.test(text)) {
        ctx.addIssue({
          code: "custom",
          message:
            "Medical diagnosis language is not allowed in Athlete Graph observations",
          path: ["interpretation"],
        });
        break;
      }
    }

    const filled = [
      data.valueNumber != null,
      data.valueText != null && data.valueText !== "",
      data.valueBoolean != null,
      data.valueOrdinal != null,
      data.valueJson != null,
    ].filter(Boolean).length;

    if (filled === 0) {
      ctx.addIssue({
        code: "custom",
        message: "Observation requires a value (number, text, boolean, ordinal, or json)",
        path: ["valueNumber"],
      });
    }

    switch (data.valueType) {
      case "number":
        if (data.valueNumber == null) {
          ctx.addIssue({
            code: "custom",
            message: "number valueType requires valueNumber",
            path: ["valueNumber"],
          });
        }
        break;
      case "text":
        if (data.valueText == null || data.valueText === "") {
          ctx.addIssue({
            code: "custom",
            message: "text valueType requires valueText",
            path: ["valueText"],
          });
        }
        break;
      case "boolean":
        if (data.valueBoolean == null) {
          ctx.addIssue({
            code: "custom",
            message: "boolean valueType requires valueBoolean",
            path: ["valueBoolean"],
          });
        }
        break;
      case "ordinal":
        if (data.valueOrdinal == null) {
          ctx.addIssue({
            code: "custom",
            message: "ordinal valueType requires valueOrdinal",
            path: ["valueOrdinal"],
          });
        }
        break;
      case "json":
        if (data.valueJson == null) {
          ctx.addIssue({
            code: "custom",
            message: "json valueType requires valueJson",
            path: ["valueJson"],
          });
        }
        break;
    }

    if (!data.recordedByUserId && !data.recordedByLabel && !data.sourceSystem) {
      ctx.addIssue({
        code: "custom",
        message:
          "Provide recordedByUserId, recordedByLabel, or sourceSystem as source identity",
        path: ["sourceSystem"],
      });
    }
  });

export type ObservationInput = z.infer<typeof observationInputSchema>;

export type ObservationValidationResult =
  | { ok: true; data: ObservationInput }
  | { ok: false; errors: string[] };

export function validateObservationInput(
  input: unknown,
): ObservationValidationResult {
  const parsed = observationInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => issue.message),
    };
  }
  return { ok: true, data: parsed.data };
}

export function isAthleteGraphDomain(value: string): value is AthleteGraphDomain {
  return (athleteGraphDomains as readonly string[]).includes(value);
}

export function isAthleteDataVisibility(
  value: string,
): value is AthleteDataVisibility {
  return (athleteDataVisibilities as readonly string[]).includes(value);
}

export function isObservationSource(value: string): value is ObservationSource {
  return (observationSources as readonly string[]).includes(value);
}

export function isObservationValueType(
  value: string,
): value is ObservationValueType {
  return (observationValueTypes as readonly string[]).includes(value);
}
