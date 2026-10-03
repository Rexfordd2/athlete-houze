import "server-only";
import postgres from "postgres";
import { postgresConnectTimeoutSeconds } from "@/db/loopback-connect-timeout";
import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";
import { completeNilRosterConnect, hashConnectCode } from "@/lib/intelligence-spine/nil-roster-connect";
import { recruitingTransferApplicationConfig } from "./application";
import { asDrizzleQueryable } from "./drizzle-queryable";
import { signRecruitingTransferBody } from "./contract";
import { disconnectExternalIdentity } from "@/lib/intelligence-spine/identity";

/** The existing pairing contract, committed atomically in isolated local mode. */
export async function completeDevelopmentNilRosterConnect(input: {
  connectCode: string; externalAthleteId: string; backfillConsented: boolean;
}) {
  const config = recruitingTransferApplicationConfig();
  const client = postgres(config.databaseUrl, { max: 1, prepare: false, connect_timeout: postgresConnectTimeoutSeconds(config.databaseUrl) });
  const database = drizzle(client, { schema });
  try {
    return await database.transaction(async (tx) => {
      const q = asDrizzleQueryable(tx);
      await q.unsafe("SELECT pg_advisory_xact_lock(hashtext($1))", [`nil-pairing-external:${input.externalAthleteId}`]);
      const codeHash = hashConnectCode(input.connectCode);
      await q.unsafe("SELECT pg_advisory_xact_lock(hashtext($1))", [`nil-pairing-code:${codeHash}`]);
      const intents = await q.unsafe<{ athlete_id: string; created_at: Date }>(
        `SELECT athlete_id, created_at FROM athlete_source_connect_intents WHERE source_app = 'nil_roster'
         AND code_hash = $1 AND consumed_at IS NULL`, [codeHash]);
      if (intents[0]) {
        const fences = await q.unsafe<{ disconnected_at: Date }>("SELECT disconnected_at FROM recruiting_pairing_fences WHERE external_account_id = $1", [input.externalAthleteId]);
        if (fences[0] && new Date(intents[0].created_at).getTime() <= new Date(fences[0].disconnected_at).getTime()) {
          return { ok: false as const, errorCode: "CONNECT_CODE_USED" as const };
        }
        // Distinct valid codes for the same athlete must not create two accounts.
        await q.unsafe("SELECT pg_advisory_xact_lock(hashtext($1))", [`nil-pairing-athlete:${intents[0].athlete_id}`]);
        const existing = await q.unsafe<{ external_athlete_id: string }>(
          `SELECT external_athlete_id FROM athlete_external_identities
           WHERE source_app = 'nil_roster' AND athlete_id = $1 AND status = 'linked'
             AND disconnected_at IS NULL FOR UPDATE`, [intents[0].athlete_id]);
        if (existing.some((row) => row.external_athlete_id !== input.externalAthleteId)) {
          return { ok: false as const, errorCode: "IDENTITY_CONFLICT" as const };
        }
      }
      // Identity write, report reattachment and one-time consumption roll back
      // together. A lost HTTP ACK is recovered via server-link-status.
      const result = await completeNilRosterConnect(tx, input);
      if (result.ok) await q.unsafe("UPDATE recruiting_pairing_fences SET outbound_revocation_id = NULL, outbound_confirmed_at = NULL WHERE external_account_id = $1", [input.externalAthleteId]);
      return result;
    });
  } finally { await client.end(); }
}

/** Idempotent revocation fences both current and delayed first-time pairings. */
export async function disconnectDevelopmentNilRosterAccount(externalAthleteId: string, expectedAthleteId?: string, revocationId?: string) {
  const config = recruitingTransferApplicationConfig();
  const client = postgres(config.databaseUrl, { max: 1, prepare: false, connect_timeout: postgresConnectTimeoutSeconds(config.databaseUrl) });
  const database = drizzle(client, { schema });
  try {
    await database.transaction(async (tx) => {
      const q = asDrizzleQueryable(tx);
      await q.unsafe("SELECT pg_advisory_xact_lock(hashtext($1))", [`nil-pairing-external:${externalAthleteId}`]);
      if (revocationId) {
        const operations = await q.unsafe<{ outbound_revocation_id: string | null }>("SELECT outbound_revocation_id FROM recruiting_pairing_fences WHERE external_account_id = $1", [externalAthleteId]);
        if (operations[0]?.outbound_revocation_id !== revocationId) throw new Error("Pairing changed while disconnect was pending");
      }
      await q.unsafe(`INSERT INTO recruiting_pairing_fences (external_account_id, disconnected_at) VALUES ($1, clock_timestamp())
        ON CONFLICT (external_account_id) DO UPDATE SET disconnected_at = EXCLUDED.disconnected_at`, [externalAthleteId]);
      const mappings = await q.unsafe<{ athlete_id: string }>("SELECT athlete_id FROM athlete_external_identities WHERE source_app = 'nil_roster' AND external_athlete_id = $1", [externalAthleteId]);
      const athleteId = mappings[0]?.athlete_id ?? expectedAthleteId;
      if (expectedAthleteId && mappings[0] && mappings[0].athlete_id !== expectedAthleteId) throw new Error("NIL account binding changed");
      if (athleteId) {
        await q.unsafe("SELECT pg_advisory_xact_lock(hashtext($1))", [`nil-pairing-athlete:${athleteId}`]);
        await q.unsafe("UPDATE athlete_source_connect_intents SET consumed_at = clock_timestamp() WHERE athlete_id = $1 AND source_app = 'nil_roster' AND consumed_at IS NULL", [athleteId]);
      }
      if (mappings[0]) await disconnectExternalIdentity(tx, {
        athleteId: mappings[0].athlete_id, sourceApp: "nil_roster", externalAthleteId,
      });
      if (revocationId) await q.unsafe("UPDATE recruiting_pairing_fences SET outbound_confirmed_at = clock_timestamp() WHERE external_account_id = $1 AND outbound_revocation_id = $2", [externalAthleteId, revocationId]);
    });
  } finally { await client.end(); }
}

export function isBoundRevocationAcknowledgement(value: unknown, expected: {
  houzeAthleteId: string; externalAthleteId: string; revocationId: string;
}): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const ack = value as Record<string, unknown>;
  return Object.keys(ack).sort().join(",") === "externalAthleteId,houzeAthleteId,revocationId,status" &&
    ack.status === "revoked" && ack.houzeAthleteId === expected.houzeAthleteId &&
    ack.externalAthleteId === expected.externalAthleteId && ack.revocationId === expected.revocationId;
}

/** The authenticated Houze owner revokes NIL first; only a bound ACK confirms it. */
export async function disconnectDevelopmentNilRosterAthlete(athleteId: string) {
  const config = recruitingTransferApplicationConfig();
  const client = postgres(config.databaseUrl, { max: 1, prepare: false, connect_timeout: postgresConnectTimeoutSeconds(config.databaseUrl) });
  const database = drizzle(client, { schema });
  try {
    const rows = await database.transaction(async (tx) => {
      const q = asDrizzleQueryable(tx);
      await q.unsafe("SELECT pg_advisory_xact_lock(hashtext($1))", [`nil-pairing-athlete:${athleteId}`]);
      const mappings = await q.unsafe<{ external_athlete_id: string }>(
        `SELECT external_athlete_id FROM athlete_external_identities WHERE athlete_id = $1
         AND source_app = 'nil_roster' AND linked_by = 'nil_roster_connect' AND consented_at IS NOT NULL`, [athleteId]);
      if (mappings.length > 1) throw new Error("NIL account binding needs review before disconnect");
      if (!mappings[0]) await q.unsafe("UPDATE athlete_source_connect_intents SET consumed_at = clock_timestamp() WHERE athlete_id = $1 AND source_app = 'nil_roster' AND consumed_at IS NULL", [athleteId]);
      return mappings;
    });
    if (!rows[0]) return;
    const externalAthleteId = rows[0].external_athlete_id;
    const revocationId = await database.transaction(async (tx) => {
      const q = asDrizzleQueryable(tx);
      await q.unsafe("SELECT pg_advisory_xact_lock(hashtext($1))", [`nil-pairing-external:${externalAthleteId}`]);
      const operations = await q.unsafe<{ outbound_revocation_id: string | null; outbound_confirmed_at: Date | null }>("SELECT outbound_revocation_id, outbound_confirmed_at FROM recruiting_pairing_fences WHERE external_account_id = $1", [externalAthleteId]);
      const pending = operations[0];
      if (pending?.outbound_revocation_id) return pending.outbound_revocation_id;
      const id = randomUUID();
      await q.unsafe(`INSERT INTO recruiting_pairing_fences (external_account_id, disconnected_at, outbound_revocation_id)
        VALUES ($1, clock_timestamp(), $2) ON CONFLICT (external_account_id) DO UPDATE
        SET disconnected_at = EXCLUDED.disconnected_at, outbound_revocation_id = EXCLUDED.outbound_revocation_id, outbound_confirmed_at = NULL`, [externalAthleteId, id]);
      return id;
    });
    const rawBody = JSON.stringify({ houzeAthleteId: athleteId, externalAthleteId, revocationId });
    const signed = signRecruitingTransferBody(rawBody, Math.floor(Date.now() / 1000), config.secret);
    const target = new URL("/api/integrations/athlete-houze/server-revoke", config.targetUrl);
    const response = await fetch(target, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000),
      headers: { "content-type": "application/json", "x-ah-source": "athlete_houze", "x-ah-timestamp": signed.timestamp, "x-ah-signature": signed.signature }, body: rawBody });
    if (!response.ok) throw new Error("NIL Roster revocation was not confirmed; retry disconnect");
    const ack: unknown = await response.json();
    if (!isBoundRevocationAcknowledgement(ack, { houzeAthleteId: athleteId, externalAthleteId, revocationId })) {
      throw new Error("NIL Roster revocation acknowledgement did not match");
    }
    await disconnectDevelopmentNilRosterAccount(externalAthleteId, athleteId, revocationId);
  } finally { await client.end(); }
}
