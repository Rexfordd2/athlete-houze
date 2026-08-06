import { z } from "zod";

/** Shared Intelligence Spine contract — schemaVersion 1.0.0 */

export const INTELLIGENCE_SPINE_SCHEMA_VERSION = "1.0.0" as const;

export const SUPPORTED_SCHEMA_VERSIONS = ["1.0.0"] as const;

export const SOURCE_APPS = ["vanta", "nil_roster", "athlete_houze"] as const;
export type SourceApp = (typeof SOURCE_APPS)[number];

export const SOURCE_ENVIRONMENTS = [
  "local",
  "test",
  "staging",
  "preview",
  "production",
] as const;

export const VANTA_EVENT_TYPES = [
  "performance.assessment.completed",
  "performance.metric.recorded",
  "performance.personal_best",
  "performance.form_flagged",
  "performance.training_session.completed",
] as const;

export const NIL_ROSTER_EVENT_TYPES = [
  "athlete.profile.updated",
  "recruiting.achievement.added",
  "recruiting.interest.updated",
  "portfolio.asset.added",
  "brand.metric.updated",
  "nil.opportunity.updated",
  "nil.readiness.updated",
] as const;

export const ALL_EVENT_TYPES = [
  ...VANTA_EVENT_TYPES,
  ...NIL_ROSTER_EVENT_TYPES,
] as const;

export type AppReportEventType = (typeof ALL_EVENT_TYPES)[number];

export const STAKEHOLDER_ROLES = [
  "athlete",
  "parent",
  "coach",
  "recruiter",
  "sponsor",
  "administrator",
] as const;

export type StakeholderRole = (typeof STAKEHOLDER_ROLES)[number];

/** Max JSON body size for ingestion (bytes). */
export const APP_REPORT_MAX_BYTES = 64_000;

const isoDateTime = z
  .string()
  .min(1)
  .refine((v) => !Number.isNaN(Date.parse(v)), {
    message: "Invalid ISO-8601 timestamp",
  });

const provenanceSchema = z
  .object({
    sourceReferences: z
      .array(
        z.object({
          type: z.string().min(1).max(80),
          id: z.string().min(1).max(200),
          label: z.string().max(200).optional(),
          url: z.string().url().optional(),
        }),
      )
      .max(20)
      .default([]),
    collectedBy: z.string().max(200).optional(),
    deviceOrSystem: z.string().max(200).optional(),
  })
  .strict();

const confidenceSchema = z
  .object({
    score: z.number().min(0).max(1).optional(),
    dataQuality: z
      .enum(["high", "medium", "low", "unknown"])
      .default("unknown"),
    notes: z.string().max(1000).optional(),
    sampleSize: z.number().int().nonnegative().optional(),
  })
  .strict();

const consentSchema = z
  .object({
    athleteConsent: z.boolean().optional(),
    guardianConsent: z.boolean().optional(),
    sharingScope: z
      .enum([
        "internal",
        "support_team",
        "share_safe",
        "restricted",
        "unknown",
      ])
      .default("unknown"),
    notes: z.string().max(500).optional(),
  })
  .strict();

const measurementSchema = z
  .object({
    name: z.string().min(1).max(120),
    value: z.number().finite(),
    unit: z.string().min(1).max(32),
    normalizedUnit: z.string().max(32).optional(),
    normalizedValue: z.number().finite().optional(),
  })
  .strict();

export const appReportPayloadSchema = z
  .object({
    summary: z.string().max(2000).optional(),
    title: z.string().max(200).optional(),
    domainHints: z.array(z.string().max(80)).max(8).optional(),
    measurements: z.array(measurementSchema).max(40).optional(),
    tags: z.array(z.string().max(80)).max(20).optional(),
    metrics: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).optional(),
    attributes: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export const appReportSchema = z
  .object({
    schemaVersion: z.enum(SUPPORTED_SCHEMA_VERSIONS),
    eventId: z.string().min(8).max(120),
    eventType: z.enum(ALL_EVENT_TYPES),
    sourceApp: z.enum(SOURCE_APPS),
    sourceEnvironment: z.enum(SOURCE_ENVIRONMENTS),
    externalAthleteId: z.string().min(1).max(200),
    athleteId: z.string().uuid().optional(),
    occurredAt: isoDateTime,
    reportedAt: isoDateTime,
    idempotencyKey: z.string().min(8).max(200),
    payload: appReportPayloadSchema,
    units: z.record(z.string(), z.string().max(32)).default({}),
    provenance: provenanceSchema.default({ sourceReferences: [] }),
    confidence: confidenceSchema.default({ dataQuality: "unknown" }),
    consent: consentSchema.default({ sharingScope: "unknown" }),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.sourceApp === "vanta") {
      if (!(VANTA_EVENT_TYPES as readonly string[]).includes(data.eventType)) {
        ctx.addIssue({
          code: "custom",
          message: "eventType is not valid for sourceApp=vanta",
          path: ["eventType"],
        });
      }
    }
    if (data.sourceApp === "nil_roster") {
      if (
        !(NIL_ROSTER_EVENT_TYPES as readonly string[]).includes(data.eventType)
      ) {
        ctx.addIssue({
          code: "custom",
          message: "eventType is not valid for sourceApp=nil_roster",
          path: ["eventType"],
        });
      }
    }
    const occurred = Date.parse(data.occurredAt);
    const reported = Date.parse(data.reportedAt);
    if (occurred > reported + 60_000) {
      ctx.addIssue({
        code: "custom",
        message: "occurredAt must not be after reportedAt",
        path: ["occurredAt"],
      });
    }
  });

export type AppReportInput = z.infer<typeof appReportSchema>;

export type ContractValidationResult =
  | { ok: true; data: AppReportInput }
  | { ok: false; errorCode: string; errors: string[] };

export function validateAppReport(
  input: unknown,
): ContractValidationResult {
  const parsed = appReportSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errorCode: "VALIDATION_FAILED",
      errors: parsed.error.issues.map(
        (issue) => `${issue.path.join(".") || "body"}: ${issue.message}`,
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

export function getPublicContractDocument() {
  return {
    schemaVersion: INTELLIGENCE_SPINE_SCHEMA_VERSION,
    supportedSchemaVersions: [...SUPPORTED_SCHEMA_VERSIONS],
    sourceApps: [...SOURCE_APPS],
    sourceEnvironments: [...SOURCE_ENVIRONMENTS],
    eventTypes: {
      vanta: [...VANTA_EVENT_TYPES],
      nil_roster: [...NIL_ROSTER_EVENT_TYPES],
    },
    requiredFields: [
      "schemaVersion",
      "eventId",
      "eventType",
      "sourceApp",
      "sourceEnvironment",
      "externalAthleteId",
      "occurredAt",
      "reportedAt",
      "idempotencyKey",
      "payload",
    ],
    optionalFields: [
      "athleteId",
      "units",
      "provenance",
      "confidence",
      "consent",
    ],
    maxPayloadBytes: APP_REPORT_MAX_BYTES,
    auth: {
      modes: ["bearer_token", "hmac_sha256"],
      headers: {
        bearer: "Authorization: Bearer <APP_REPORT_TOKEN>",
        hmac: [
          "X-AH-Signature: sha256=<hex>",
          "X-AH-Timestamp: <unix-seconds>",
          "X-AH-Key-Id: <optional>",
        ],
      },
      replayWindowSeconds: 300,
    },
    endpoints: {
      ingest: "POST /api/app-reports",
      list: "GET /api/app-reports?athleteId=<uuid>",
      intelligence: "GET /api/athletes/<athleteId>/intelligence",
      contract: "GET /api/integrations/contract",
    },
  };
}
