/**
 * Read-only: compare applied journal count vs repo FitMap tags. No secrets.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

const PENDING = [
  "0021_recruiting_fitmap",
  "0022_recruiting_fitmap_foundation",
  "0023_recruiting_fitmap_research",
  "0024_recruiting_fitmap_family",
] as const;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("DATABASE_URL=missing");
    return;
  }
  const parsed = new URL(url);
  const fingerprint = createHash("sha256").update(parsed.host).digest("hex").slice(0, 12);
  const db = parsed.pathname.replace(/^\//, "").split("/")[0] || "";
  console.log(`host_fingerprint=${fingerprint}`);
  console.log(`db_name=${db}`);
  console.log(`neon_api_key_set=${Boolean(process.env.NEON_API_KEY)}`);
  console.log(`legal_privacy_set=${Boolean(process.env.LEGAL_PRIVACY_VERSION)}`);
  console.log(`legal_terms_set=${Boolean(process.env.LEGAL_TERMS_VERSION)}`);
  console.log(`legal_approved_at_set=${Boolean(process.env.LEGAL_APPROVED_AT)}`);
  console.log(`legal_approved_by_set=${Boolean(process.env.LEGAL_APPROVED_BY)}`);

  for (const tag of PENDING) {
    const sqlPath = path.join(process.cwd(), "src/db/migrations", `${tag}.sql`);
    const body = readFileSync(sqlPath, "utf8");
    const hash = createHash("sha256").update(body).digest("hex").slice(0, 12);
    console.log(`pending_sql=${tag} sha12=${hash} bytes=${body.length}`);
  }

  const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 15 });
  try {
    const rows = await sql<{ id: number; hash: string }[]>`
      SELECT id, hash FROM drizzle.__drizzle_migrations ORDER BY id ASC
    `;
    console.log(`applied_count=${rows.length}`);
    console.log(`last_applied_id=${rows[rows.length - 1]?.id ?? "none"}`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "unknown");
  process.exit(1);
});
