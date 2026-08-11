/**
 * Safe preflight for football-beta preview — never prints secret values.
 */
import "dotenv/config";
import dotenv from "dotenv";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });

function present(name: string): boolean {
  return Boolean(process.env[name]?.trim());
}

function hostClass(url: string): string {
  try {
    const u = new URL(url.replace(/^postgresql:/i, "http:"));
    const parts = u.hostname.split(".");
    return parts.slice(-2).join(".");
  } catch {
    return "unparseable";
  }
}

async function main() {
  const authDoc = existsSync(
    path.join(process.cwd(), "docs/PRODUCTION_AUTHORIZATION_MODEL.md"),
  );
  console.log("PRODUCTION_AUTHORIZATION_MODEL.md:", authDoc ? "present" : "MISSING");

  const requiredSecrets = [
    "DATABASE_URL",
    "DEMO_ATHLETE_ID",
    "RECRUITING_BOARD_SESSION_STORE",
    "RECRUITING_ENGINE_MODE",
    "RECRUITING_ENGINE_SERVICE_URL",
    "RECRUITING_ENGINE_SERVICE_TOKEN",
  ];
  for (const key of requiredSecrets) {
    console.log(`env.${key}:`, present(key) ? "set" : "MISSING");
  }

  const legal = [
    "LEGAL_PRIVACY_VERSION",
    "LEGAL_TERMS_VERSION",
    "LEGAL_APPROVED_AT",
    "LEGAL_APPROVED_BY",
  ];
  for (const key of legal) {
    console.log(`env.${key}:`, present(key) ? "set" : "MISSING");
  }

  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) {
    console.log("db_journal: skipped (no DATABASE_URL)");
    process.exitCode = 1;
    return;
  }

  console.log("db_host_class:", hostClass(dbUrl));

  const sql = postgres(dbUrl, {
    max: 1,
    connect_timeout: 10,
    idle_timeout: 5,
  });

  try {
    const rows = await sql<{ n: number }[]>`
      select count(*)::int as n from drizzle.__drizzle_migrations
    `;
    const applied = rows[0]?.n ?? 0;
    const journal = JSON.parse(
      readFileSync(
        path.join(process.cwd(), "src/db/migrations/meta/_journal.json"),
        "utf8",
      ),
    ) as { entries: Array<{ tag: string }> };
    console.log("journal_applied_count:", applied);
    console.log(
      "latest_tag:",
      journal.entries[applied - 1]?.tag ?? "(none)",
    );
    console.log(
      "next_pending:",
      journal.entries[applied]?.tag ?? "(none — at head)",
    );
    console.log(
      "through_0017:",
      journal.entries[applied - 1]?.tag === "0017_privacy_consent_and_dsar",
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    console.log("db_check_error:", msg.slice(0, 160));
    process.exitCode = 1;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

void main();
