#!/usr/bin/env tsx
/**
 * Read-only AI quota diagnostic for the preview database.
 *
 * Reports, per athlete (redacted id prefix), audit-row counts in the last
 * hour and 24 hours grouped by safety outcome, plus stuck in-flight rows and
 * duplicate idempotency keys. Never prints message content, emails, or
 * full identifiers.
 */
import { sql } from "drizzle-orm";
import { loadPreviewEnv } from "@/lib/deployment/load-preview-env";
import { getDb } from "@/db/client";

loadPreviewEnv({ override: true });
process.env.CLOUDFLARE_WORKERS = "1";

function redact(id: string): string {
  return `${id.slice(0, 8)}…`;
}

async function main() {
  const db = getDb();

  const perAthlete = (await db.execute(sql`
    select
      athlete_id,
      safety_outcome,
      success,
      count(*)::int as n,
      max(created_at) as last_at
    from recruiting_message_ai_audits
    where created_at >= now() - interval '24 hours'
    group by athlete_id, safety_outcome, success
    order by athlete_id, n desc
  `)) as unknown as { rows: Array<Record<string, unknown>> };

  const hourly = (await db.execute(sql`
    select athlete_id, count(*)::int as n
    from recruiting_message_ai_audits
    where created_at >= now() - interval '1 hour'
    group by athlete_id
  `)) as unknown as { rows: Array<Record<string, unknown>> };

  const inflight = (await db.execute(sql`
    select athlete_id, message_id, created_at
    from recruiting_message_ai_audits
    where safety_outcome = 'in_flight'
    order by created_at desc
    limit 20
  `)) as unknown as { rows: Array<Record<string, unknown>> };

  const dupes = (await db.execute(sql`
    select message_id, idempotency_key, count(*)::int as n
    from recruiting_message_ai_audits
    where idempotency_key is not null
      and created_at >= now() - interval '24 hours'
    group by message_id, idempotency_key
    having count(*) > 1
    limit 20
  `)) as unknown as { rows: Array<Record<string, unknown>> };

  const consumed = (await db.execute(sql`
    select
      athlete_id,
      count(*) filter (where success = true)::int as provider_success,
      count(*) filter (where success = false and safety_outcome in ('invented_facts_blocked','safety_blocked'))::int as provider_attempt_blocked,
      count(*) filter (where success = false and safety_outcome in ('quota_exhausted','provider_error','unavailable','rate_limited','busy'))::int as non_consuming_failures,
      count(*)::int as total_rows
    from recruiting_message_ai_audits
    where created_at >= now() - interval '24 hours'
    group by athlete_id
    order by total_rows desc
  `)) as unknown as { rows: Array<Record<string, unknown>> };

  console.log("=== last-24h audit rows by athlete + outcome (redacted) ===");
  for (const r of perAthlete.rows) {
    console.log(
      `${redact(String(r.athlete_id))} outcome=${String(r.safety_outcome)} success=${String(r.success)} n=${String(r.n)} last=${String(r.last_at)}`,
    );
  }

  console.log("\n=== last-1h total rows by athlete ===");
  for (const r of hourly.rows) {
    console.log(`${redact(String(r.athlete_id))} n=${String(r.n)}`);
  }

  console.log("\n=== stuck in_flight rows ===");
  console.log(inflight.rows.length === 0 ? "(none)" : `${inflight.rows.length} rows`);
  for (const r of inflight.rows) {
    console.log(`${redact(String(r.athlete_id))} msg=${redact(String(r.message_id))} at=${String(r.created_at)}`);
  }

  console.log("\n=== duplicate idempotency keys (24h) ===");
  console.log(dupes.rows.length === 0 ? "(none)" : `${dupes.rows.length} keys`);

  const history = (await db.execute(sql`
    select
      date_trunc('day', created_at) as day,
      safety_outcome,
      success,
      provider,
      count(*)::int as n,
      sum(coalesce((token_usage_json->>'neurons')::numeric, 0))::int as neurons
    from recruiting_message_ai_audits
    where created_at >= now() - interval '7 days'
    group by 1, 2, 3, 4
    order by 1 desc, n desc
  `)) as unknown as { rows: Array<Record<string, unknown>> };

  console.log("\n=== 7-day history by day/outcome ===");
  for (const r of history.rows) {
    console.log(
      `${String(r.day).slice(0, 10)} outcome=${String(r.safety_outcome)} success=${String(r.success)} provider=${String(r.provider)} n=${String(r.n)} neurons=${String(r.neurons)}`,
    );
  }

  console.log("\n=== consumption classification (24h) ===");
  console.log("athlete | providerSuccess | providerBlocked | nonConsumingFailures | totalRows(currently all count toward app quota)");
  for (const r of consumed.rows) {
    console.log(
      `${redact(String(r.athlete_id))} | ${String(r.provider_success)} | ${String(r.provider_attempt_blocked)} | ${String(r.non_consuming_failures)} | ${String(r.total_rows)}`,
    );
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error("diagnose-ai-quota failed:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  },
);
