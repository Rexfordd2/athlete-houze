#!/usr/bin/env tsx
/**
 * Read-only audit of published Passports whose active share links lack a
 * valid reviewed proof-card scope. Classification uses the production
 * runtime parseApprovedShareScope once per Passport. Never prints
 * credentials, names, emails, tokens, or card copy. Refuses the local
 * preview database.
 *
 * Usage: supply PRODUCTION_AUDIT_DATABASE_URL or DATABASE_URL that
 * classifies as production against PRODUCTION_DATABASE_HOST_FINGERPRINT.
 * Prefer a scoped read-only role. Do not load preview dotenv files. Do not
 * repoint production to preview.
 *
 * Optional verification (does not print secrets):
 *   PRODUCTION_AUDIT_DATABASE_NAME — must match current_database()
 *   PRODUCTION_AUDIT_IDENTITY_CONFIRMED=confirmed — owner assertion that
 *     the name/branch/role is the deployed Worker target
 *   AUDIT_SYNTHETIC_ATHLETE_IDS / AUDIT_REAL_ATHLETE_IDS — UUID lists
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import postgres from "postgres";
import {
  PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  PRODUCTION_WORKER_NAME,
  databaseHostFingerprint,
  isClassifiedProductionDatabase,
} from "@/lib/deployment/preview-environment";
import {
  defaultSyntheticAthleteIds,
  parseAuthorizedIdList,
  redactAuditError,
  summarizeShareScopeAudit,
  type AuditPassportRow,
  type AuditProofCardRow,
  type AuditReviewEventRow,
} from "@/lib/passport/production-share-scope-audit";

function hostFingerprintHash(host: string): string {
  return createHash("sha256").update(host.toLowerCase()).digest("hex").slice(0, 12);
}

function extractJsonArray(text: string): unknown[] {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end < start) return [];
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function workerSecretNames(): string[] {
  const result = spawnSync(
    "npx",
    ["wrangler", "secret", "list", "--name", PRODUCTION_WORKER_NAME, "--format", "json"],
    { encoding: "utf8", timeout: 30_000 },
  );
  const parsed = extractJsonArray(`${result.stdout ?? ""}\n${result.stderr ?? ""}`);
  return parsed
    .map((row) =>
      row && typeof row === "object" && "name" in row && typeof row.name === "string"
        ? row.name
        : "",
    )
    .filter(Boolean);
}

function currentWorkerVersionId(): string | null {
  const result = spawnSync(
    "npx",
    ["wrangler", "deployments", "list", "--name", PRODUCTION_WORKER_NAME, "--json"],
    { encoding: "utf8", timeout: 30_000 },
  );
  if (result.status !== 0) return null;
  try {
    const parsed = JSON.parse(result.stdout || "[]") as Array<{
      id?: string;
      versions?: Array<{ version_id?: string }>;
    }>;
    const latest = parsed.at(-1);
    return latest?.versions?.[0]?.version_id ?? latest?.id ?? null;
  } catch {
    return null;
  }
}

function auditConnectionUrl(): string {
  return (
    process.env.PRODUCTION_AUDIT_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    ""
  );
}

function printPreparedQuery() {
  console.log("prepared_query=see scripts/audit-production-passport-share-scope.ts");
  console.log(
    "owner_action=run this script with PRODUCTION_AUDIT_DATABASE_URL (preferred) or DATABASE_URL classified against PRODUCTION_DATABASE_HOST_FINGERPRINT using a scoped read-only role; confirm database name/branch/role against the production Worker; do not use preview; do not paste credentials into chat",
  );
}

async function main() {
  const url = auditConnectionUrl();
  const fingerprint =
    process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT?.trim() ||
    PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT;
  const expectedDatabaseName =
    process.env.PRODUCTION_AUDIT_DATABASE_NAME?.trim() || "";
  const identityConfirmed =
    process.env.PRODUCTION_AUDIT_IDENTITY_CONFIRMED?.trim() === "confirmed";

  console.log("audit=production_passport_share_scope");
  console.log("mode=read_only");
  console.log(`worker=${PRODUCTION_WORKER_NAME}`);
  console.log(`database_url_configured=${Boolean(url)}`);
  const dedicatedUrl = process.env.PRODUCTION_AUDIT_DATABASE_URL?.trim() ?? "";
  const sessionUrl = process.env.DATABASE_URL?.trim() ?? "";
  console.log(`dedicated_audit_url_configured=${Boolean(dedicatedUrl)}`);
  console.log(
    `dedicated_audit_url_distinct_from_session_database_url=${Boolean(dedicatedUrl) && dedicatedUrl !== sessionUrl}`,
  );

  const host = url ? databaseHostFingerprint(url) : null;
  const classifiedProduction = isClassifiedProductionDatabase(url, fingerprint);
  console.log(`classified_production=${classifiedProduction}`);
  console.log(`host_fingerprint_hash=${host ? hostFingerprintHash(host) : "none"}`);
  console.log(
    `host_match_is_not_full_identity=true`,
  );

  const secretNames = workerSecretNames();
  console.log(`worker_database_secret_present=${secretNames.includes("DATABASE_URL")}`);
  const versionId = currentWorkerVersionId();
  console.log(`worker_latest_version_id=${versionId ?? "unknown"}`);

  if (!url) {
    console.log("result=UNKNOWN");
    console.log("reason=missing_database_url");
    printPreparedQuery();
    process.exit(2);
  }

  if (!classifiedProduction) {
    console.log("result=UNKNOWN");
    console.log(
      dedicatedUrl && dedicatedUrl === sessionUrl
        ? "reason=dedicated_audit_url_matches_session_preview_url; preview_or_other_host_must_not_be_used_as_production_evidence"
        : "reason=connection_is_not_production_fingerprint; preview_or_other_host_must_not_be_used_as_production_evidence",
    );
    printPreparedQuery();
    process.exit(2);
  }

  const sql = postgres(url, {
    prepare: false,
    max: 1,
    connect_timeout: 15,
    ssl: "require",
  });

  try {
    const summary = await sql.begin(async (tx) => {
      await tx`SET TRANSACTION READ ONLY, ISOLATION LEVEL REPEATABLE READ`;

      const [identity] = await tx<{ db: string; role: string }[]>`
        SELECT current_database() AS db, current_user AS role
      `;
      const databaseName = identity?.db ?? "unknown";
      const databaseRole = identity?.role ?? "unknown";
      const nameMatches =
        expectedDatabaseName.length > 0 && databaseName === expectedDatabaseName;
      const identityVerified = nameMatches || identityConfirmed;
      console.log(`database_name=${databaseName}`);
      console.log(`database_role=${databaseRole}`);
      console.log(`database_name_matches_expected=${nameMatches}`);
      console.log(`database_identity_verified=${identityVerified}`);

      if (!identityVerified) {
        return null;
      }

      const publishedRows = await tx<{ n: string }[]>`
        SELECT COUNT(*)::text AS n
        FROM athlete_passports
        WHERE status = 'published'
      `;
      const activeLinkRows = await tx<{ n: string }[]>`
        SELECT COUNT(*)::text AS n
        FROM passport_share_links
        WHERE status = 'active'
          AND (expires_at IS NULL OR expires_at > NOW())
      `;
      const passportRows = await tx<
        {
          id: string;
          athlete_id: string;
          metadata: Record<string, unknown> | null;
          display_name: string | null;
          headline: string | null;
          active_link_count: string;
        }[]
      >`
        SELECT
          p.id,
          p.athlete_id,
          p.metadata,
          p.display_name,
          p.headline,
          (
            SELECT COUNT(*)::text
            FROM passport_share_links l
            WHERE l.passport_id = p.id
              AND l.status = 'active'
              AND (l.expires_at IS NULL OR l.expires_at > NOW())
          ) AS active_link_count
        FROM athlete_passports p
        WHERE p.status = 'published'
          AND EXISTS (
            SELECT 1
            FROM passport_share_links l
            WHERE l.passport_id = p.id
              AND l.status = 'active'
              AND (l.expires_at IS NULL OR l.expires_at > NOW())
          )
      `;

      const passportIds = passportRows.map((row) => row.id);
      const cardRows =
        passportIds.length === 0
          ? []
          : await tx<{ id: string; passport_id: string; approval_status: string; visibility: string }[]>`
              SELECT id, passport_id, approval_status, visibility
              FROM passport_proof_cards
              WHERE passport_id = ANY(${passportIds})
            `;
      const eventRows =
        passportIds.length === 0
          ? []
          : await tx<{ entity_id: string; event_type: string; metadata: Record<string, unknown> | null }[]>`
              SELECT entity_id, event_type, metadata
              FROM review_events
              WHERE entity_type = 'athlete_passport'
                AND entity_id = ANY(${passportIds})
            `;

      const cardsByPassport = new Map<string, AuditProofCardRow[]>();
      for (const card of cardRows) {
        const list = cardsByPassport.get(card.passport_id) ?? [];
        list.push({
          id: card.id,
          approvalStatus: card.approval_status,
          visibility: card.visibility,
        });
        cardsByPassport.set(card.passport_id, list);
      }
      const eventsByPassport = new Map<string, AuditReviewEventRow[]>();
      for (const event of eventRows) {
        const list = eventsByPassport.get(event.entity_id) ?? [];
        list.push({ eventType: event.event_type, metadata: event.metadata });
        eventsByPassport.set(event.entity_id, list);
      }

      const auditRows: AuditPassportRow[] = passportRows.map((row) => ({
        passportId: row.id,
        athleteId: row.athlete_id,
        metadata: row.metadata,
        displayName: row.display_name,
        headline: row.headline,
        activeLinkCount: Number(row.active_link_count),
        proofCards: cardsByPassport.get(row.id) ?? [],
        reviewEvents: eventsByPassport.get(row.id) ?? [],
      }));

      return summarizeShareScopeAudit(
        {
          publishedPassports: Number(publishedRows[0]?.n ?? "0"),
          activeShareLinks: Number(activeLinkRows[0]?.n ?? "0"),
        },
        auditRows,
        {
          syntheticAthleteIds: defaultSyntheticAthleteIds(
            process.env.AUDIT_SYNTHETIC_ATHLETE_IDS,
          ),
          realAthleteIds: parseAuthorizedIdList(process.env.AUDIT_REAL_ATHLETE_IDS),
        },
      );
    });

    if (!summary) {
      console.log("result=UNKNOWN");
      console.log(
        "reason=production_host_matched_but_database_name_or_role_not_verified_against_deployment_records",
      );
      console.log(
        "owner_action=set PRODUCTION_AUDIT_DATABASE_NAME to the deployed database name, or PRODUCTION_AUDIT_IDENTITY_CONFIRMED=confirmed after comparing name/branch/role to the Worker target; do not use preview counts",
      );
      process.exit(2);
    }

    console.log(`published_passports=${summary.publishedPassports}`);
    console.log(`active_share_links=${summary.activeShareLinks}`);
    console.log(`published_with_active_link=${summary.publishedWithActiveLink}`);
    console.log(`published_active_valid_scope=${summary.validScope}`);
    console.log(
      `published_active_missing_or_invalid_scope=${summary.missingOrInvalidScope}`,
    );
    console.log(
      `valid_plus_invalid_equals_published_with_active_link=${summary.validPlusInvalidEqualsTotal}`,
    );
    console.log(
      `distinct_affected_shareable_proof_cards=${summary.distinctAffectedShareableProofCards}`,
    );
    console.log(`identity_synthetic=${summary.identitySynthetic}`);
    console.log(`identity_real=${summary.identityReal}`);
    console.log(`identity_unknown=${summary.identityUnknown}`);
    console.log(
      `identity_name_heuristic_synthetic_or_preview=${summary.nameHeuristicSyntheticOrPreview}`,
    );
    console.log(
      `identity_name_heuristic_is_not_verified_identity=true`,
    );
    console.log(
      `missing_scope_passports_with_any_approval_review_event=${summary.missingScopeWithAnyApprovalEvent}`,
    );
    console.log(
      `missing_scope_passports_with_content_specific_share_scope_approval=${summary.missingScopeWithContentSpecificReviewEvidence}`,
    );
    console.log(
      `any_approval_event_is_not_proof_of_shared_content=true`,
    );
    console.log(
      `stricter_valid_empty_reviewed_by=${summary.stricterEmptyReviewedBy}`,
    );
    console.log(
      `stricter_valid_empty_reviewed_at=${summary.stricterEmptyReviewedAt}`,
    );
    console.log(`stricter_valid_empty_cards=${summary.stricterEmptyCards}`);
    console.log(
      `invalid_reason_missing=${summary.invalidReasonCounts.missing}`,
    );
    console.log(
      `invalid_reason_not_object=${summary.invalidReasonCounts.not_object}`,
    );
    console.log(
      `invalid_reason_unsupported_version=${summary.invalidReasonCounts.unsupported_version}`,
    );
    console.log(
      `invalid_reason_reviewed_fields_not_strings=${summary.invalidReasonCounts.reviewed_fields_not_strings}`,
    );
    console.log(
      `invalid_reason_cards_missing_or_not_array=${summary.invalidReasonCounts.cards_missing_or_not_array}`,
    );
    console.log(
      `invalid_reason_malformed_card_entry=${summary.invalidReasonCounts.malformed_card_entry}`,
    );
    console.log("current_inventory_is_not_historical_access_evidence=true");
    console.log("mass_revoke=not_performed");
    console.log("approvals_invented=no");
    console.log("result=COUNTED");
    console.log(
      "recovery=owner_re-review_of_specific_real_records_if_content_specific_review_evidence_cannot_establish_approved_content; use the existing Approve path; do not mass-revoke",
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error("result=UNKNOWN");
  console.error(`reason=${redactAuditError(error)}`);
  process.exit(1);
});
