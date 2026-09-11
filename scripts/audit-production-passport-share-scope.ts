#!/usr/bin/env tsx
/**
 * Read-only audit of published Passports whose active share links lack a
 * valid reviewed proof-card scope. Never prints credentials, names, emails,
 * tokens, or card copy. Refuses the local preview database.
 *
 * Usage: DATABASE_URL must classify as production against
 * PRODUCTION_DATABASE_HOST_FINGERPRINT. Do not repoint production to preview.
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

const SYNTHETIC_NAME_SQL = `%Synthetic Share Fixture%`;
const PREVIEW_NAME_SQL = `%Preview %`;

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
    ["wrangler", "secret", "list", "--name", PRODUCTION_WORKER_NAME, "--json"],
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

async function main() {
  const url = process.env.DATABASE_URL?.trim() ?? "";
  const fingerprint =
    process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT?.trim() ||
    PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT;

  console.log("audit=production_passport_share_scope");
  console.log("mode=read_only");
  console.log(`worker=${PRODUCTION_WORKER_NAME}`);
  console.log(`database_url_configured=${Boolean(url)}`);

  const host = url ? databaseHostFingerprint(url) : null;
  const classifiedProduction = isClassifiedProductionDatabase(url, fingerprint);
  console.log(`classified_production=${classifiedProduction}`);
  console.log(`host_fingerprint_hash=${host ? hostFingerprintHash(host) : "none"}`);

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
      "reason=connection_is_not_production_fingerprint; preview_or_other_host_must_not_be_used_as_production_evidence",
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
    const [identity] = await sql<{ db: string }[]>`
      SELECT current_database() AS db
    `;
    console.log(`database_name=${identity?.db ?? "unknown"}`);

    const publishedRows = await sql<{ n: string }[]>`
      SELECT COUNT(*)::text AS n
      FROM athlete_passports
      WHERE status = 'published'
    `;
    const activeLinkRows = await sql<{ n: string }[]>`
      SELECT COUNT(*)::text AS n
      FROM passport_share_links
      WHERE status = 'active'
        AND (expires_at IS NULL OR expires_at > NOW())
    `;
    const publishedWithActiveRows = await sql<{ n: string }[]>`
      SELECT COUNT(DISTINCT p.id)::text AS n
      FROM athlete_passports p
      JOIN passport_share_links l ON l.passport_id = p.id
      WHERE p.status = 'published'
        AND l.status = 'active'
        AND (l.expires_at IS NULL OR l.expires_at > NOW())
    `;
    const missingScopeRows = await sql<{ n: string }[]>`
      SELECT COUNT(DISTINCT p.id)::text AS n
      FROM athlete_passports p
      JOIN passport_share_links l ON l.passport_id = p.id
      WHERE p.status = 'published'
        AND l.status = 'active'
        AND (l.expires_at IS NULL OR l.expires_at > NOW())
        AND (
          p.metadata->'approvedShareScope' IS NULL
          OR jsonb_typeof(p.metadata->'approvedShareScope') <> 'object'
          OR (p.metadata->'approvedShareScope'->>'version') IS DISTINCT FROM '1'
          OR jsonb_typeof(p.metadata->'approvedShareScope'->'cards') <> 'array'
          OR COALESCE(p.metadata->'approvedShareScope'->>'reviewedBy', '') = ''
          OR COALESCE(p.metadata->'approvedShareScope'->>'reviewedAt', '') = ''
        )
    `;
    const validScopeRows = await sql<{ n: string }[]>`
      SELECT COUNT(DISTINCT p.id)::text AS n
      FROM athlete_passports p
      JOIN passport_share_links l ON l.passport_id = p.id
      WHERE p.status = 'published'
        AND l.status = 'active'
        AND (l.expires_at IS NULL OR l.expires_at > NOW())
        AND jsonb_typeof(p.metadata->'approvedShareScope') = 'object'
        AND (p.metadata->'approvedShareScope'->>'version') = '1'
        AND jsonb_typeof(p.metadata->'approvedShareScope'->'cards') = 'array'
        AND COALESCE(p.metadata->'approvedShareScope'->>'reviewedBy', '') <> ''
        AND COALESCE(p.metadata->'approvedShareScope'->>'reviewedAt', '') <> ''
    `;
    const syntheticMissingRows = await sql<{ n: string }[]>`
      SELECT COUNT(DISTINCT p.id)::text AS n
      FROM athlete_passports p
      JOIN passport_share_links l ON l.passport_id = p.id
      WHERE p.status = 'published'
        AND l.status = 'active'
        AND (l.expires_at IS NULL OR l.expires_at > NOW())
        AND (
          p.display_name ILIKE ${SYNTHETIC_NAME_SQL}
          OR p.display_name ILIKE ${PREVIEW_NAME_SQL}
          OR p.headline ILIKE '%Synthetic fixture%'
        )
        AND (
          p.metadata->'approvedShareScope' IS NULL
          OR jsonb_typeof(p.metadata->'approvedShareScope') <> 'object'
          OR (p.metadata->'approvedShareScope'->>'version') IS DISTINCT FROM '1'
        )
    `;
    const shareableCardsOnMissingRows = await sql<{ n: string }[]>`
      SELECT COUNT(c.id)::text AS n
      FROM passport_proof_cards c
      JOIN athlete_passports p ON p.id = c.passport_id
      JOIN passport_share_links l ON l.passport_id = p.id
      WHERE p.status = 'published'
        AND l.status = 'active'
        AND (l.expires_at IS NULL OR l.expires_at > NOW())
        AND c.approval_status = 'approved'
        AND c.visibility IN ('private_share', 'public_demo')
        AND (
          p.metadata->'approvedShareScope' IS NULL
          OR jsonb_typeof(p.metadata->'approvedShareScope') <> 'object'
          OR (p.metadata->'approvedShareScope'->>'version') IS DISTINCT FROM '1'
        )
    `;
    const reviewEventsPresentRows = await sql<{ n: string }[]>`
      SELECT COUNT(DISTINCT p.id)::text AS n
      FROM athlete_passports p
      JOIN passport_share_links l ON l.passport_id = p.id
      JOIN review_events e ON e.entity_id = p.id AND e.entity_type = 'athlete_passport'
      WHERE p.status = 'published'
        AND l.status = 'active'
        AND (l.expires_at IS NULL OR l.expires_at > NOW())
        AND (
          p.metadata->'approvedShareScope' IS NULL
          OR jsonb_typeof(p.metadata->'approvedShareScope') <> 'object'
          OR (p.metadata->'approvedShareScope'->>'version') IS DISTINCT FROM '1'
        )
        AND e.event_type = 'approved'
    `;

    const count = (rows: { n: string }[]) => rows[0]?.n ?? "0";
    const publishedActive = Number(count(publishedWithActiveRows));
    const missing = Number(count(missingScopeRows));
    const synthetic = Number(count(syntheticMissingRows));
    const realish = Math.max(0, missing - synthetic);

    console.log(`published_passports=${count(publishedRows)}`);
    console.log(`active_share_links=${count(activeLinkRows)}`);
    console.log(`published_with_active_link=${publishedActive}`);
    console.log(`published_active_valid_scope=${count(validScopeRows)}`);
    console.log(`published_active_missing_or_invalid_scope=${missing}`);
    console.log(`of_those_synthetic_or_preview_named=${synthetic}`);
    console.log(`of_those_not_matching_synthetic_or_preview_name=${realish}`);
    console.log(
      `approved_shareable_cards_on_missing_scope=${count(shareableCardsOnMissingRows)}`,
    );
    console.log(
      `missing_scope_passports_with_any_approval_review_event=${count(reviewEventsPresentRows)}`,
    );
    console.log("mass_revoke=not_performed");
    console.log("approvals_invented=no");
    console.log("result=COUNTED");
    console.log(
      "recovery=owner_re-review_of_specific_real_records_if_review_history_cannot_establish_approved_content",
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

function printPreparedQuery() {
  console.log("prepared_query=see scripts/audit-production-passport-share-scope.ts");
  console.log(
    "owner_action=run this script with the production Worker DATABASE_URL classified against PRODUCTION_DATABASE_HOST_FINGERPRINT; do not use preview",
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "audit_failed";
  console.error(`result=UNKNOWN`);
  console.error(`reason=${message.slice(0, 180)}`);
  process.exit(1);
});
