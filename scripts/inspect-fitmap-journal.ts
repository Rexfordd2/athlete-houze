/**
 * Read-only journal / FitMap table inspect. Never prints DATABASE_URL.
 */
import { createHash } from "node:crypto";
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("DATABASE_URL=missing");
    return;
  }

  let host = "";
  let db = "";
  try {
    const parsed = new URL(url);
    host = parsed.host;
    db = (parsed.pathname || "").replace(/^\//, "").split("/")[0] || "";
  } catch {
    console.error("FAIL: DATABASE_URL is not a valid URL");
    process.exit(1);
  }

  const fingerprint = createHash("sha256").update(host).digest("hex").slice(0, 12);
  console.log(`host_fingerprint=${fingerprint}`);
  console.log(`db_name=${db}`);
  console.log(
    `is_loopback=${host.startsWith("localhost") || host.startsWith("127.0.0.1")}`,
  );
  console.log(`looks_neon=${host.includes("neon.tech")}`);

  const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 15 });
  try {
    const rows = await sql<{ id: number; hash: string; created_at: string }[]>`
      SELECT id, hash, created_at::text AS created_at
      FROM drizzle.__drizzle_migrations
      ORDER BY created_at ASC, id ASC
    `;
    console.log(`journal_row_count=${rows.length}`);

    const fitmap = await sql<{ table_name: string }[]>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name LIKE 'recruiting_fitmap%'
      ORDER BY table_name
    `;
    console.log(
      `fitmap_tables=${fitmap.map((row) => row.table_name).join(",") || "NONE"}`,
    );

    const keys = await sql<{ table_name: string }[]>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN (
          'athlete_graph_evidence',
          'athlete_user_relationships',
          'consent_records',
          'recruiting_board_sessions',
          'recruiting_fitmap_decisions',
          'recruiting_fitmap_family_workspaces'
        )
      ORDER BY table_name
    `;
    console.log(`key_tables=${keys.map((row) => row.table_name).join(",") || "NONE"}`);
  } catch (error) {
    console.log(
      `inspect_error=${error instanceof Error ? error.message : "unknown"}`,
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "unknown");
  process.exit(1);
});
