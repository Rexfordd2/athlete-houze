import { z } from "zod";
import {
  EVIDENCE_CATEGORIES,
  VERIFICATION_STATUSES,
  normalizeIncomingEvidenceEvent,
} from "./canonical";

/** Shared Intelligence Spine contract — schemaVersion 1.0.0 */

export const INTELLIGENCE_SPINE_SCHEMA_VERSION = "1.0.0" as const;

export const SUPPORTED_SCHEMA_VERSIONS = ["1.0.0"] as const;

export const SOURCE_APPS = [
  "vanta",
  "nil_roster",
  "athlete_houze",
  "gamespeed",
  "secrets_to_athleticism",
] as const;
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

/** Internal session / Houze-derived evidence — never invents external facts. */
export const ATHLETE_HOUZE_EVENT_TYPES = [
  "session.intake.completed",
  "session.recruiting_board.scored",
  "session.portfolio_preview.generated",
  "session.command_center.updated",
] as const;

/** App-recorded GameSpeed practice rounds — not independently verified football performance. */
export const GAMESPEED_EVENT_TYPES = ["gamespeed.round.completed"] as const;

/**
 * Consented Secrets learning completions only. Conversations, journals,
 * health details, and camera media are not events on this contract.
 */
export const SECRETS_EVENT_TYPES = ["learning.activity.completed"] as const;

export const SECRETS_ACTIVITY_OUTCOMES = [
  "none",
  "monitor",
  "stop",
  "completed",
] as const;

const SECRETS_PRIVATE_KEY =
  /health|injury|medical|diagnosis|illness|phi|body.?comp|journal|conversation|transcript|message|camera|media|video|image|raw_|universalAthleticism/i;

export const ALL_EVENT_TYPES = [
  ...VANTA_EVENT_TYPES,
  ...NIL_ROSTER_EVENT_TYPES,
  ...ATHLETE_HOUZE_EVENT_TYPES,
  ...GAMESPEED_EVENT_TYPES,
  ...SECRETS_EVENT_TYPES,
] as const;

export { EVIDENCE_CATEGORIES, VERIFICATION_STATUSES };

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
    /** Canonical contract fields folded into provenance for storage. */
    sourceRecordId: z.string().min(1).max(200).optional(),
    correlationId: z.string().min(1).max(200).optional(),
    evidenceCategory: z.enum(EVIDENCE_CATEGORIES).optional(),
    verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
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
    if (data.sourceApp === "athlete_houze") {
      if (
        !(ATHLETE_HOUZE_EVENT_TYPES as readonly string[]).includes(
          data.eventType,
        )
      ) {
        ctx.addIssue({
          code: "custom",
          message: "eventType is not valid for sourceApp=athlete_houze",
          path: ["eventType"],
        });
      }
    }
    if (data.sourceApp === "gamespeed") {
      if (
        !(GAMESPEED_EVENT_TYPES as readonly string[]).includes(data.eventType)
      ) {
        ctx.addIssue({
          code: "custom",
          message: "eventType is not valid for sourceApp=gamespeed",
          path: ["eventType"],
        });
      }
      const metrics = data.payload.metrics ?? {};
      const attributes = data.payload.attributes ?? {};
      if (typeof metrics.score !== "number" || !Number.isFinite(metrics.score)) {
        ctx.addIssue({
          code: "custom",
          message: "gamespeed.round.completed requires payload.metrics.score",
          path: ["payload", "metrics", "score"],
        });
      }
      if (typeof attributes.client_round_id !== "string" || !attributes.client_round_id) {
        ctx.addIssue({
          code: "custom",
          message:
            "gamespeed.round.completed requires payload.attributes.client_round_id",
          path: ["payload", "attributes", "client_round_id"],
        });
      }
    }
    if (data.sourceApp === "secrets_to_athleticism") {
      if (
        !(SECRETS_EVENT_TYPES as readonly string[]).includes(data.eventType)
      ) {
        ctx.addIssue({
          code: "custom",
          message:
            "eventType is not valid for sourceApp=secrets_to_athleticism",
          path: ["eventType"],
        });
      }
      const attributes = data.payload.attributes ?? {};
      const activityId = attributes.activity_id;
      const activityKind = attributes.activity_kind;
      const outcome = attributes.outcome;
      const title =
        typeof data.payload.title === "string"
          ? data.payload.title
          : attributes.title;
      if (typeof activityId !== "string" || activityId.length < 1) {
        ctx.addIssue({
          code: "custom",
          message:
            "learning.activity.completed requires payload.attributes.activity_id",
          path: ["payload", "attributes", "activity_id"],
        });
      }
      if (typeof activityKind !== "string" || activityKind.length < 1) {
        ctx.addIssue({
          code: "custom",
          message:
            "learning.activity.completed requires payload.attributes.activity_kind",
          path: ["payload", "attributes", "activity_kind"],
        });
      }
      if (typeof title !== "string" || title.trim().length < 1) {
        ctx.addIssue({
          code: "custom",
          message: "learning.activity.completed requires a short title",
          path: ["payload", "title"],
        });
      }
      if (
        typeof outcome !== "string" ||
        !(SECRETS_ACTIVITY_OUTCOMES as readonly string[]).includes(outcome)
      ) {
        ctx.addIssue({
          code: "custom",
          message:
            "learning.activity.completed requires payload.attributes.outcome of none, monitor, stop, or completed",
          path: ["payload", "attributes", "outcome"],
        });
      }
      if ((data.payload.summary?.length ?? 0) > 280) {
        ctx.addIssue({
          code: "custom",
          message:
            "Secrets summaries stay within 280 characters and cannot carry a conversation",
          path: ["payload", "summary"],
        });
      }
      rejectPrivateSecretsFields(data.payload, ["payload"], ctx);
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

function rejectPrivateSecretsFields(
  value: unknown,
  path: string[],
  ctx: z.RefinementCtx,
) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      rejectPrivateSecretsFields(item, [...path, String(index)], ctx),
    );
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (SECRETS_PRIVATE_KEY.test(key)) {
      ctx.addIssue({
        code: "custom",
        message:
          "Secrets deliveries cannot include coaching conversations, journals, health details, or camera media",
        path: [...path, key],
      });
    }
    rejectPrivateSecretsFields(child, [...path, key], ctx);
  }
}

export type AppReportInput = z.infer<typeof appReportSchema>;

export type ContractValidationResult =
  | { ok: true; data: AppReportInput }
  | { ok: false; errorCode: string; errors: string[] };

export function validateAppReport(
  input: unknown,
): ContractValidationResult {
  const normalized = normalizeIncomingEvidenceEvent(input);
  if (
    isRecord(normalized) &&
    typeof normalized.schemaVersion === "string" &&
    !(SUPPORTED_SCHEMA_VERSIONS as readonly string[]).includes(
      normalized.schemaVersion,
    )
  ) {
    return {
      ok: false,
      errorCode: "UNSUPPORTED_SCHEMA_VERSION",
      errors: [
        `schemaVersion: unsupported version ${normalized.schemaVersion}`,
      ],
    };
  }

  const parsed = appReportSchema.safeParse(normalized);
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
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
      athlete_houze: [...ATHLETE_HOUZE_EVENT_TYPES],
      gamespeed: [...GAMESPEED_EVENT_TYPES],
      secrets_to_athleticism: [...SECRETS_EVENT_TYPES],
    },
    canonicalFields: [
      "eventId",
      "eventType",
      "schemaVersion",
      "sourceSystem",
      "sourceRecordId",
      "canonicalAthleteId",
      "occurredAt",
      "receivedAt",
      "evidenceCategory",
      "evidencePayload",
      "provenance",
      "verificationStatus",
      "confidence",
      "consentScope",
      "idempotencyKey",
      "correlationId",
    ],
    fieldAliases: {
      sourceSystem: "sourceApp",
      canonicalAthleteId: "athleteId",
      receivedAt: "reportedAt",
      evidencePayload: "payload",
      consentScope: "consent.sharingScope",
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
      "sourceRecordId",
      "correlationId",
      "evidenceCategory",
      "verificationStatus",
      "consentScope",
      "sourceSystem",
      "canonicalAthleteId",
      "receivedAt",
      "evidencePayload",
    ],
    evidenceCategories: [...EVIDENCE_CATEGORIES],
    verificationStatuses: [...VERIFICATION_STATUSES],
    identityResolution: {
      mode: "stable_identifier_or_operator_mapping",
      fuzzyPersonalDataMatching: false,
      autoLinkOnClaimedAthleteId: false,
      unmappedBehavior: "quarantine_unresolved",
      nilRosterProductionEnrollment: "pairing_code_plus_signed_in_source_user",
      canaryDoesNotMarkConnected: true,
    },
    producerNotes: {
      nil_opportunity_updated:
        "Each status/revision change needs a distinct eventId and idempotencyKey derived from the stable source record plus an immutable sourceRevision. Hashing opportunity+status without a source revision can suppress a later legitimate return to an earlier state. Synthetic canary delivery never marks Connected. Production Connected requires consented account ownership plus an actual production nil.opportunity.updated delivery. Private deal amounts, contracts, and business contacts stay out of public Passports and college drafts. Opportunity activity is not athletic merit or guaranteed earnings.",
      gamespeed_round_completed:
        "Import only saved round fields. This is app-recorded practice evidence, not independently verified football performance. Coach-facing use requires a separate athlete share choice.",
      secrets_learning_activity_completed:
        "Import only a consented learning completion: activity id, kind, title, time, sport, and outcome (none, monitor, stop, or completed). Do not import coaching conversations, journals, health details, or camera media.",
    },
    maxPayloadBytes: APP_REPORT_MAX_BYTES,
    auth: {
      modes: ["bearer_token", "hmac_sha256"],
      headers: {
        bearer: "Authorization: Bearer <APP_REPORT_TOKEN>",
        hmac: [
          "X-AH-Signature: sha256=<hex>",
          "X-AH-Timestamp: <unix-seconds>",
          "X-AH-Key-Id: <optional>",
          "X-AH-Source: nil_roster (production enrollment; canary may omit)",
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
