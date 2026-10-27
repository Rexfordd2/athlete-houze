import { z } from "zod";

/**
 * Partner proposals, NOT a credential, source allowlist, or OAuth grant.
 * New apps cannot ingest until a separate reviewed adapter, scoped identity
 * mapping, consent, and signed-delivery acceptance have shipped.
 */
export const PARTNER_VERTICAL_IDS = [
  "recruiting",
  "training",
  "team_management",
  "sports_analytics",
] as const;

export type PartnerVertical = (typeof PARTNER_VERTICAL_IDS)[number];

export const PARTNER_VERTICALS: readonly {
  id: PartnerVertical;
  label: string;
  description: string;
}[] = [
  {
    id: "recruiting",
    label: "Recruiting and exposure",
    description: "Verified recruiting activity, roster research, and share-approved film metadata.",
  },
  {
    id: "training",
    label: "Training and development",
    description: "Source-attested training sessions and measured performance summaries.",
  },
  {
    id: "team_management",
    label: "Team and school management",
    description: "Athlete-approved schedule summaries and identity information.",
  },
  {
    id: "sports_analytics",
    label: "Sports analytics",
    description: "Provenanced assessments and sport-specific analysis with clear limitations.",
  },
];

export const PARTNER_EVIDENCE_TYPES = [
  "athlete_profile_summary",
  "verified_recruiting_activity",
  "sport_video_metadata",
  "training_session_summary",
  "performance_assessment",
  "team_schedule_summary",
] as const;

export type PartnerEvidenceType = (typeof PARTNER_EVIDENCE_TYPES)[number];

const ALLOWED_EVIDENCE_BY_VERTICAL: Record<PartnerVertical, readonly PartnerEvidenceType[]> = {
  recruiting: ["athlete_profile_summary", "verified_recruiting_activity", "sport_video_metadata"],
  training: ["athlete_profile_summary", "training_session_summary", "performance_assessment"],
  team_management: ["athlete_profile_summary", "team_schedule_summary"],
  sports_analytics: ["sport_video_metadata", "training_session_summary", "performance_assessment"],
};

const publicHttpsUrl = z
  .string()
  .url()
  .max(2048)
  .refine((value) => value.startsWith("https://"), "A public HTTPS URL is required");

export const partnerApplicationManifestSchema = z
  .object({
    schemaVersion: z.literal("1.0.0"),
    providerSlug: z.string().min(3).max(48).regex(/^[a-z][a-z0-9_]*$/),
    displayName: z.string().trim().min(2).max(80),
    vertical: z.enum(PARTNER_VERTICAL_IDS),
    proposedConnection: z.enum(["signed_webhook", "oauth2", "manual_file_import"]),
    requestedEvidence: z.array(z.enum(PARTNER_EVIDENCE_TYPES)).min(1).max(6),
    privacyPolicyUrl: publicHttpsUrl,
    athleteOrGuardianOptIn: z.literal(true),
    revocationSupported: z.literal(true),
    containsSensitiveHealthData: z.literal(false),
    automatedCoachOutreach: z.literal(false),
    claimsIndependentlyVerifiedPerformance: z.literal(false),
  })
  .strict()
  .superRefine((manifest, ctx) => {
    const allowed = ALLOWED_EVIDENCE_BY_VERTICAL[manifest.vertical];
    for (const evidence of manifest.requestedEvidence) {
      if (!allowed.includes(evidence)) {
        ctx.addIssue({
          code: "custom",
          path: ["requestedEvidence"],
          message: "This evidence type is not allowed for the selected partner vertical",
        });
      }
    }
    if (new Set(manifest.requestedEvidence).size !== manifest.requestedEvidence.length) {
      ctx.addIssue({
        code: "custom",
        path: ["requestedEvidence"],
        message: "Requested evidence categories must be unique",
      });
    }
  });

export type PartnerApplicationManifest = z.infer<typeof partnerApplicationManifestSchema>;

export type PartnerAssessment =
  | {
      acceptedForManualReview: true;
      connectionAuthorized: false;
      manifest: PartnerApplicationManifest;
      errors: [];
    }
  | {
      acceptedForManualReview: false;
      connectionAuthorized: false;
      errors: string[];
    };

/**
 * Validation is a documentation/triage helper only. No route accepts this
 * manifest as permission to read a user, mint a secret, or ingest evidence.
 * Do not echo untrusted field contents in errors.
 */
export function assessPartnerApplication(input: unknown): PartnerAssessment {
  const result = partnerApplicationManifestSchema.safeParse(input);
  if (!result.success) {
    return {
      acceptedForManualReview: false,
      connectionAuthorized: false,
      errors: result.error.issues.map((issue) => issue.path.join(".") || issue.code),
    };
  }
  return {
    acceptedForManualReview: true,
    connectionAuthorized: false,
    manifest: result.data,
    errors: [],
  };
}
