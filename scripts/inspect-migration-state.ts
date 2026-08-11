#!/usr/bin/env tsx
/**
 * Read-only production migration inspection.
 *
 * Reports which Intelligence Spine objects exist and how many Drizzle
 * migrations have been applied. Performs no writes and never prints the
 * connection string — only a non-reversible host fingerprint.
 */
import { createHash } from "node:crypto";
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

const SPINE_TABLES = [
  "athlete_external_identities",
  "app_reports",
  "intelligence_briefs",
  "app_report_audit_events",
  "intelligence_snapshots",
];

const SPINE_INDEXES = [
  "app_reports_source_idempotency_uidx",
  "app_reports_source_event_uidx",
  "athlete_external_identities_source_external_uidx",
  "intelligence_snapshots_athlete_version_uidx",
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set — cannot inspect migration state.");
    process.exit(1);
  }

  const host = new URL(url).host;
  const fingerprint = createHash("sha256").update(host).digest("hex").slice(0, 12);
  console.log(`Database host fingerprint: ${fingerprint}`);

  const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 10 });

  try {
    const tables = await sql<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY(${SPINE_TABLES})
    `;
    const present = new Set(tables.map((row) => row.table_name));
    console.log("\nIntelligence Spine tables:");
    for (const table of SPINE_TABLES) {
      console.log(`  ${present.has(table) ? "PRESENT" : "MISSING"}  ${table}`);
    }

    const indexes = await sql<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND indexname = ANY(${SPINE_INDEXES})
    `;
    const indexSet = new Set(indexes.map((row) => row.indexname));
    console.log("\nIdempotency / identity unique indexes:");
    for (const index of SPINE_INDEXES) {
      console.log(`  ${indexSet.has(index) ? "PRESENT" : "MISSING"}  ${index}`);
    }

    // Distinguish "migration 0020 missing" from "journal under-counts because
    // earlier schema was applied with drizzle-kit push".
    const earlierTables = [
      "athlete_graph_evidence",
      "athlete_stakeholder_invitations",
      "consent_records",
      "athlete_user_relationships",
      "recruiting_messages",
    ];
    const earlier = await sql<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY(${earlierTables})
    `;
    const earlierPresent = new Set(earlier.map((row) => row.table_name));
    console.log("\nMigrations 0015-0019 sample tables:");
    for (const table of earlierTables) {
      console.log(
        `  ${earlierPresent.has(table) ? "PRESENT" : "MISSING"}  ${table}`,
      );
    }

    const applied = await sql<{ count: string }[]>`
      SELECT count(*)::text AS count FROM drizzle.__drizzle_migrations
    `.catch(() => null);
    console.log(
      `\nApplied Drizzle migrations: ${applied ? applied[0]!.count : "journal table unavailable"}`,
    );

    const rowCounts = await sql<{ app_reports: string; identities: string }[]>`
      SELECT
        (SELECT count(*)::text FROM app_reports) AS app_reports,
        (SELECT count(*)::text FROM athlete_external_identities) AS identities
    `.catch(() => null);
    if (rowCounts) {
      console.log(
        `Row counts — app_reports: ${rowCounts[0]!.app_reports}, athlete_external_identities: ${rowCounts[0]!.identities}`,
      );
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error(
    "Migration inspection failed:",
    error instanceof Error ? error.message : "unknown error",
  );
  process.exit(1);
});
