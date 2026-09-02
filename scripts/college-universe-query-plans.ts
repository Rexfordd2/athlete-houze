/**
 * Read-only production query-plan + exception breakdown.
 * Never prints DATABASE_URL.
 */
import Module from "node:module";
const moduleLoad = Module as unknown as { _load: (...args: unknown[]) => unknown };
const originalLoad = moduleLoad._load;
moduleLoad._load = function (...args: unknown[]) {
  if (args[0] === "server-only") return {};
  return originalLoad.apply(this, args);
};
import dotenv from "dotenv";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });
dotenv.config();

function firstPlanLine(rows: unknown): string {
  return (rows as Array<{ "QUERY PLAN": string }>)
    .map((row) => row["QUERY PLAN"])
    .join(" | ");
}

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing");
  const host = new URL(url).hostname;
  const sql = postgres(url, { max: 1, ssl: "require", connect_timeout: 30 });
  try {
    const fingerprint = host.split(".")[0]?.slice(-12) ?? "unknown";
    const exceptions = await sql<{ kind: string; count: string }[]>`
      select exception_kind as kind, count(*)::text as count
      from college_universe_reconciliation_exceptions
      where status = 'open'
      group by exception_kind
      order by exception_kind
    `;
    const indexes = await sql<{ indexname: string }[]>`
      select indexname
      from pg_indexes
      where tablename like 'college_universe%'
      order by indexname
    `;
    const nameSearch = await sql`
      explain select id from college_universe_institutions
      where normalized_name = 'university of texas at austin'
      limit 1
    `;
    const aliasSearch = await sql`
      explain select institution_id from college_universe_aliases
      where normalized_alias = 'ut austin'
      limit 5
    `;
    const stateFilter = await sql`
      explain select id from college_universe_institutions
      where state = 'TX' and institution_status = 'current'
      order by official_name
      limit 25
    `;
    const browsePage = await sql`
      explain select id from college_universe_institutions
      where is_published = true
        and (institution_type is null or institution_type not in ('less_than_two_year', 'certificate'))
      order by official_name
      limit 25 offset 0
    `;
    const footballFilter = await sql`
      explain select p.id
      from college_universe_athletic_programs p
      where p.sport = 'football' and p.governing_body = 'ncaa' and p.division = 'I FBS'
      limit 25
    `;
    const profile = await sql`
      explain select id from college_universe_institutions
      where public_key = 'unitid:228778'
      limit 1
    `;
    const unitid = await sql`
      explain select id from college_universe_institutions
      where ipeds_unitid = '228778'
      limit 1
    `;
    console.log(
      JSON.stringify({
        neonHostFingerprint: fingerprint,
        openExceptions: exceptions,
        indexCount: indexes.length,
        indexes: indexes.map((row) => row.indexname),
        plans: {
          nameSearch: firstPlanLine(nameSearch),
          aliasSearch: firstPlanLine(aliasSearch),
          stateFilter: firstPlanLine(stateFilter),
          browsePage: firstPlanLine(browsePage),
          footballFilter: firstPlanLine(footballFilter),
          profileLookup: firstPlanLine(profile),
          unitidLookup: firstPlanLine(unitid),
        },
      }),
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message.slice(0, 500) : error);
  process.exit(1);
});
