import { readFile } from "node:fs/promises";
import postgres from "postgres";

const text = await readFile(new URL("../../.env.local", import.meta.url), "utf8");
const line = text.split(/\r?\n/).find((entry) => entry.startsWith("DATABASE_URL="));
if (!line) throw new Error("DATABASE_URL missing");
const url = line.slice("DATABASE_URL=".length);
const started = Date.now();
const sql = postgres(url, { max: 1, prepare: false, connect_timeout: 20 });
try {
  const rows = await sql.unsafe(
    "select current_database() as database, current_setting('server_version') as version, inet_server_addr()::text as addr, inet_server_port() as port",
  );
  const cols = await sql.unsafe(
    "select exists (select 1 from information_schema.columns where table_schema='public' and table_name='users' and column_name='clerk_subject') as clerk_subject, to_regclass('drizzle.__drizzle_migrations') is not null as journal",
  );
  const counts = await sql.unsafe(
    "select (select count(*)::int from users) as users, (select count(*)::int from athletes) as athletes",
  );
  console.log(JSON.stringify({
    ms: Date.now() - started,
    database: rows[0].database,
    version: rows[0].version,
    addr: rows[0].addr,
    port: Number(rows[0].port),
    clerk_subject: cols[0].clerk_subject,
    journal: cols[0].journal,
    users: counts[0].users,
    athletes: counts[0].athletes,
  }));
} finally {
  await sql.end({ timeout: 5 });
}
