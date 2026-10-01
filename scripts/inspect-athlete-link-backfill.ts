#!/usr/bin/env tsx
/**
 * Read-only inspection of authenticated athlete-link repair candidates.
 * Prints counts only — never emails, names, athlete ids, or connection strings.
 */
import { createHash } from "node:crypto";
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

const DEMO_ID = "00000000-0000-4000-8000-000000000001";

const REQUIRED_COLUMNS: Array<{ table: string; column: string }> = [
  { table: "users", column: "active_athlete_id" },
  { table: "consent_records", column: "user_id" },
  { table: "consent_records", column: "document_type" },
  { table: "athletes", column: "classification" },
  { table: "athletes", column: "primary_sport" },
  { table: "athletes", column: "position_code" },
  { table: "athletes", column: "home_state" },
  { table: "recruiting_board_sessions", column: "authenticated_owner_user_id" },
];

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("DATABASE_URL is not set — cannot inspect athlete links.");
    process.exit(1);
  }

  const host = new URL(url).host;
  const fingerprint = createHash("sha256").update(host).digest("hex").slice(0, 12);
  console.log(`host_fingerprint=${fingerprint}`);

  const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 10, ssl: "require" });
  try {
    const columns = await sql<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (
          (table_name = 'users' AND column_name = 'active_athlete_id')
          OR (table_name = 'consent_records' AND column_name IN ('user_id', 'document_type'))
          OR (table_name = 'athletes' AND column_name IN ('classification', 'primary_sport', 'position_code', 'home_state', 'user_id'))
          OR (table_name = 'recruiting_board_sessions' AND column_name = 'authenticated_owner_user_id')
        )
    `;
    const present = new Set(columns.map((row) => `${row.table_name}.${row.column_name}`));
    console.log("schema_columns");
    for (const item of REQUIRED_COLUMNS) {
      const key = `${item.table}.${item.column}`;
      console.log(`  ${present.has(key) ? "PRESENT" : "MISSING"}  ${key}`);
    }

    const tables = await sql<{ table_name: string }[]>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN (
          'users',
          'athletes',
          'athlete_user_relationships',
          'consent_records',
          'recruiting_board_sessions',
          'anonymous_athlete_claims'
        )
    `;
    const tableSet = new Set(tables.map((row) => row.table_name));
    console.log("schema_tables");
    for (const table of [
      "users",
      "athletes",
      "athlete_user_relationships",
      "consent_records",
      "recruiting_board_sessions",
      "anonymous_athlete_claims",
    ]) {
      console.log(`  ${tableSet.has(table) ? "PRESENT" : "MISSING"}  ${table}`);
    }

    const journal = await sql<{ c: number }[]>`
      SELECT count(*)::int AS c FROM drizzle.__drizzle_migrations
    `.catch(() => null);
    console.log(`drizzle_migrations_applied=${journal?.[0]?.c ?? "unavailable"}`);

    const hasActiveLink = present.has("users.active_athlete_id");
    const hasConsentUser = present.has("consent_records.user_id");
    const hasOwner = present.has("recruiting_board_sessions.authenticated_owner_user_id");
    const hasClaims = tableSet.has("anonymous_athlete_claims");

    const [counts] = await sql<
      {
        users: number;
        athletes: number;
        memberships: number;
        active_links: number | null;
        duplicate_memberships: number;
        unresolved: number;
        consent_unlinked: number | null;
      }[]
    >`
      SELECT
        (SELECT count(*)::int FROM users) AS users,
        (SELECT count(*)::int FROM athletes) AS athletes,
        (SELECT count(*)::int FROM athlete_user_relationships WHERE status = 'active') AS memberships,
        ${
          hasActiveLink
            ? sql`(SELECT count(*)::int FROM users WHERE active_athlete_id IS NOT NULL)`
            : sql`NULL::int`
        } AS active_links,
        (
          SELECT count(*)::int FROM (
            SELECT user_id, athlete_id, relationship_type
            FROM athlete_user_relationships
            WHERE status = 'active'
            GROUP BY 1, 2, 3
            HAVING count(*) > 1
          ) d
        ) AS duplicate_memberships,
        (
          SELECT count(*)::int FROM users u
          WHERE ${
            hasActiveLink
              ? sql`u.active_athlete_id IS NULL`
              : sql`true`
          }
            AND (
              EXISTS (
                SELECT 1 FROM athletes a
                WHERE a.user_id = u.id AND a.id <> ${DEMO_ID}::uuid
              )
              OR EXISTS (
                SELECT 1 FROM athlete_user_relationships r
                WHERE r.user_id = u.id AND r.status = 'active'
              )
              OR ${
                hasOwner
                  ? sql`EXISTS (
                      SELECT 1 FROM recruiting_board_sessions s
                      WHERE s.authenticated_owner_user_id = u.id
                    )`
                  : sql`false`
              }
              OR ${
                hasClaims
                  ? sql`EXISTS (
                      SELECT 1 FROM anonymous_athlete_claims c
                      WHERE c.user_id = u.id AND c.status = 'claimed'
                    )`
                  : sql`false`
              }
            )
        ) AS unresolved,
        ${
          hasConsentUser
            ? sql`(
                SELECT count(*)::int FROM consent_records
                WHERE user_id IS NULL AND (athlete_id IS NOT NULL OR session_id IS NOT NULL)
              )`
            : sql`NULL::int`
        } AS consent_unlinked
    `;

    console.log("inspect_athlete_links_counts");
    console.log(`users=${counts?.users ?? 0}`);
    console.log(`athletes=${counts?.athletes ?? 0}`);
    console.log(`memberships=${counts?.memberships ?? 0}`);
    console.log(
      `active_links=${hasActiveLink ? (counts?.active_links ?? 0) : "column_missing"}`,
    );
    console.log(`duplicate_memberships=${counts?.duplicate_memberships ?? 0}`);
    console.log(`unresolved=${counts?.unresolved ?? 0}`);
    if (hasActiveLink) {
      const [reasons] = await sql<
        {
          unresolved_owned_athlete: number;
          unresolved_membership: number;
          unresolved_session_owner: number;
          unresolved_claim: number;
        }[]
      >`
        SELECT
          (
            SELECT count(*)::int FROM users u
            WHERE u.active_athlete_id IS NULL
              AND EXISTS (
                SELECT 1 FROM athletes a
                WHERE a.user_id = u.id AND a.id <> ${DEMO_ID}::uuid
              )
          ) AS unresolved_owned_athlete,
          (
            SELECT count(*)::int FROM users u
            WHERE u.active_athlete_id IS NULL
              AND EXISTS (
                SELECT 1 FROM athlete_user_relationships r
                WHERE r.user_id = u.id AND r.status = 'active'
              )
          ) AS unresolved_membership,
          (
            SELECT count(*)::int FROM users u
            WHERE u.active_athlete_id IS NULL
              AND EXISTS (
                SELECT 1 FROM recruiting_board_sessions s
                WHERE s.authenticated_owner_user_id = u.id
              )
          ) AS unresolved_session_owner,
          (
            SELECT count(*)::int FROM users u
            WHERE u.active_athlete_id IS NULL
              AND EXISTS (
                SELECT 1 FROM anonymous_athlete_claims c
                WHERE c.user_id = u.id AND c.status = 'claimed'
              )
          ) AS unresolved_claim
      `;
      console.log(`unresolved_owned_athlete=${reasons?.unresolved_owned_athlete ?? 0}`);
      console.log(`unresolved_membership=${reasons?.unresolved_membership ?? 0}`);
      console.log(`unresolved_session_owner=${reasons?.unresolved_session_owner ?? 0}`);
      console.log(`unresolved_claim=${reasons?.unresolved_claim ?? 0}`);
    }
    console.log(
      `consent_unlinked=${hasConsentUser ? (counts?.consent_unlinked ?? 0) : "column_missing"}`,
    );
    if (hasConsentUser && present.has("consent_records.document_type")) {
      const [dupes] = await sql<{ consent_user_version_dupes: number }[]>`
        SELECT count(*)::int AS consent_user_version_dupes FROM (
          SELECT user_id, document_type, policy_version
          FROM consent_records
          WHERE user_id IS NOT NULL AND document_type IS NOT NULL
          GROUP BY 1, 2, 3
          HAVING count(*) > 1
        ) d
      `;
      console.log(`consent_user_version_dupes=${dupes?.consent_user_version_dupes ?? 0}`);
    }
    try {
      const [football] = await sql<{ football_programs: number }[]>`
        SELECT count(*)::int AS football_programs
        FROM college_universe_athletic_programs
        WHERE lower(coalesce(sport, '')) LIKE '%football%'
           OR lower(coalesce(program_name, '')) LIKE '%football%'
      `;
      console.log(`football_programs=${football?.football_programs ?? 0}`);
    } catch {
      console.log("football_programs=unavailable");
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error(
    "INSPECT_ATHLETE_LINKS_FAIL:",
    error instanceof Error ? error.message : "unknown",
  );
  process.exit(1);
});
