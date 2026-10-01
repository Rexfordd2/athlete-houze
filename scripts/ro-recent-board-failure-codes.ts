#!/usr/bin/env tsx
/**
 * Read-only sanitized Recruiting Board failure aggregates.
 * Prints no session IDs, athlete IDs, claim material, or full error text.
 */
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL missing");
  const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 15 });
  try {
    const rows = await sql<
      {
        status: string;
        stage: string | null;
        source_type: string | null;
        engine_mode: string | null;
        engine_status: string | null;
        engine_internal_error_code: string | null;
        error_internal_kind: string;
        athlete_kind: string;
        has_job: boolean;
        has_public_error: boolean;
        c: number;
      }[]
    >`
      SELECT
        status::text AS status,
        coalesce(package_summary_json->>'stage', '') AS stage,
        source_type::text AS source_type,
        engine_mode::text AS engine_mode,
        engine_status::text AS engine_status,
        engine_internal_error_code::text AS engine_internal_error_code,
        CASE
          WHEN error_internal IS NULL OR btrim(error_internal) = '' THEN 'empty'
          WHEN error_internal ~ '^[A-Z0-9_]+$' THEN error_internal
          ELSE 'nonsafe'
        END AS error_internal_kind,
        CASE
          WHEN athlete_id LIKE 'web-athlete-%' THEN 'claim_key'
          WHEN athlete_id ~ '^[0-9a-f-]{36}$' THEN 'uuid'
          ELSE 'other'
        END AS athlete_kind,
        (external_job_id IS NOT NULL AND btrim(external_job_id) <> '') AS has_job,
        (engine_public_error IS NOT NULL AND btrim(engine_public_error) <> '') AS has_public_error,
        count(*)::int AS c
      FROM recruiting_board_sessions
      WHERE created_at > now() - interval '36 hours'
      GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9, 10
      ORDER BY c DESC
    `;
    for (const row of rows) {
      console.log(JSON.stringify(row));
    }

    const pubs = await sql<{ kind: string; c: number }[]>`
      SELECT
        CASE
          WHEN engine_public_error ILIKE 'We could not start%' THEN 'could_not_start'
          WHEN engine_public_error ILIKE 'We could not finish%' THEN 'could_not_finish'
          WHEN engine_public_error ILIKE '%not configured%' THEN 'not_configured'
          WHEN engine_public_error ILIKE '%temporarily unavailable%' THEN 'unavailable'
          WHEN engine_public_error ILIKE '%try again%' THEN 'try_again'
          WHEN engine_public_error IS NULL OR btrim(engine_public_error) = '' THEN 'empty'
          ELSE 'other_safe'
        END AS kind,
        count(*)::int AS c
      FROM recruiting_board_sessions
      WHERE created_at > now() - interval '36 hours'
        AND status = 'failed'
      GROUP BY 1
    `;
    for (const row of pubs) {
      console.log(`public_error_kind=${JSON.stringify(row)}`);
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error("ro_board_failure_codes_failed");
  console.error(err instanceof Error ? err.message.slice(0, 160) : "err");
  process.exit(1);
});
