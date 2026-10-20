/**
 * Read-only persistence probes for the P3 QA browser matrix.
 *
 * A journey passes only when the write it drove through the UI is in the
 * database behind the server, so the specs read rows directly. The client
 * connects only to a local disposable database or to the verified P3 QA Neon
 * branch database. It never writes; every mutation goes through the app.
 */
import postgres from "postgres";
import { classifyMigrationTarget } from "../../src/lib/deployment/migration-target";
import { loadTestingEnv } from "./authenticated-acceptance";

const P3_QA_ENDPOINT = "ep-rapid-moon-b8fiiy1m";
const P3_QA_DATABASE = "athlete_houze_p3_qa";

let client: postgres.Sql | null = null;

export function p3QaDatabaseFailure(databaseUrl: string | undefined): string | null {
  const url = databaseUrl?.trim();
  if (!url) return "DATABASE_URL is not set for persistence probes";
  const target = classifyMigrationTarget(url);
  if (!target) return "DATABASE_URL could not be classified";
  if (target.classification === "production") return "DATABASE_URL is production";
  if (target.classification === "local") return null;
  if (target.endpointId === P3_QA_ENDPOINT && target.database === P3_QA_DATABASE) {
    return null;
  }
  return "DATABASE_URL is neither a local database nor the verified P3 QA branch";
}

function sql(): postgres.Sql {
  if (client) return client;
  loadTestingEnv();
  const url = process.env.DATABASE_URL;
  const failure = p3QaDatabaseFailure(url);
  if (failure) throw new Error(`P3 QA persistence probe refused: ${failure}.`);
  client = postgres(url!.trim(), {
    max: 2,
    idle_timeout: 5,
    connection: { default_transaction_read_only: true },
  });
  return client;
}

export async function closeP3QaDb(): Promise<void> {
  if (!client) return;
  await client.end({ timeout: 5 });
  client = null;
}

export type UserRow = {
  id: string;
  email: string;
  role: string;
  active_athlete_id: string | null;
};

export async function userByEmail(email: string): Promise<UserRow | null> {
  const rows = await sql()<UserRow[]>`
    select id, email, role, active_athlete_id from users where lower(email) = lower(${email})
  `;
  return rows[0] ?? null;
}

export type AthleteRow = {
  id: string;
  display_name: string;
  primary_sport: string | null;
  position_code: string | null;
  classification: string | null;
};

export async function athletesByName(displayName: string): Promise<AthleteRow[]> {
  return sql()<AthleteRow[]>`
    select id, display_name, primary_sport, position_code, classification
    from athletes where display_name = ${displayName}
  `;
}

export async function additionalSports(athleteId: string): Promise<string[]> {
  const rows = await sql()<{ sport_code: string }[]>`
    select sport_code from athlete_additional_sports where athlete_id = ${athleteId}
    order by sport_code
  `;
  return rows.map((row) => row.sport_code);
}

export type RelationshipRow = {
  athlete_id: string;
  relationship_type: string;
  status: string;
};

export async function relationshipsForUser(userId: string): Promise<RelationshipRow[]> {
  return sql()<RelationshipRow[]>`
    select athlete_id, relationship_type, status from athlete_user_relationships
    where user_id = ${userId} order by created_at
  `;
}

export async function countRows(
  table:
    | "users"
    | "athletes"
    | "athlete_observations"
    | "college_universe_research_saves"
    | "recruiting_board_sessions"
    | "recruiting_messages"
    | "app_reports"
    | "consent_records",
  where?: { column: string; value: string },
): Promise<number> {
  const db = sql();
  const rows = where
    ? await db<{ count: string }[]>`
        select count(*)::text as count from ${db(table)} where ${db(where.column)} = ${where.value}
      `
    : await db<{ count: string }[]>`select count(*)::text as count from ${db(table)}`;
  return Number(rows[0]?.count ?? 0);
}

export async function observations(athleteId: string, attributeKey: string) {
  return sql()<
    {
      value_number: string | null;
      value_text: string | null;
      source: string;
      source_system: string | null;
      unit: string | null;
      observed_at: Date;
      recorded_at: Date;
    }[]
  >`
    select o.value_number::text as value_number, o.value_text, o.source, o.source_system,
      o.unit, o.observed_at, o.recorded_at
    from athlete_observations o
    join athlete_graph_attribute_definitions d on d.id = o.attribute_definition_id
    where o.athlete_id = ${athleteId} and d.attribute_key = ${attributeKey}
      and o.archived_at is null
    order by o.recorded_at
  `;
}

export async function researchSaves(athleteId: string) {
  return sql()<{ institution_public_key: string; list_kind: string }[]>`
    select institution_public_key, list_kind from college_universe_research_saves
    where athlete_id = ${athleteId} order by created_at
  `;
}

/** Saves stored before athlete scoping (null athlete id) for one account. */
export async function legacyResearchSaves(userId: string) {
  return sql()<{ institution_public_key: string; list_kind: string; athlete_id: string | null }[]>`
    select s.institution_public_key, s.list_kind, s.athlete_id
    from college_universe_research_saves s join users u on u.clerk_subject = s.owner_subject
    where u.id = ${userId} and s.athlete_id is null order by s.created_at
  `;
}

export async function boardSessions(athleteId: string) {
  return sql()<{ id: string; status: string; authenticated_owner_user_id: string | null }[]>`
    select id, status, authenticated_owner_user_id from recruiting_board_sessions
    where athlete_id = ${athleteId} order by created_at
  `;
}

export async function boardTargetStatus(sessionId: string, targetId: string) {
  const rows = await sql()<{ status: string }[]>`
    select status from recruiting_board_targets where session_id = ${sessionId} and id = ${targetId}
  `;
  return rows[0]?.status ?? null;
}

export async function messagesForAthlete(athleteId: string) {
  return sql()<
    {
      id: string;
      status: string;
      subject: string;
      body: string;
      current_version: number;
      copied_at: Date | null;
      manually_sent_at: Date | null;
      is_practice_draft: boolean;
    }[]
  >`
    select id, status, subject, body, current_version, copied_at, manually_sent_at, is_practice_draft
    from recruiting_messages where athlete_id = ${athleteId} order by created_at
  `;
}

export async function autopilotAction(actionId: string) {
  const rows = await sql()<
    { status: string; approval_status: string | null; human_review_required: boolean; athlete_id: string }[]
  >`
    select status, approval_status, human_review_required, athlete_id
    from autopilot_actions where id = ${actionId}
  `;
  return rows[0] ?? null;
}

export async function appReports(athleteId: string | null, sourceApp: string) {
  return athleteId
    ? sql()<{ id: string; identity_status: string; event_id: string }[]>`
        select id, identity_status, event_id from app_reports
        where athlete_id = ${athleteId} and source_app = ${sourceApp}
      `
    : sql()<{ id: string; identity_status: string; event_id: string }[]>`
        select id, identity_status, event_id from app_reports
        where athlete_id is null and source_app = ${sourceApp}
      `;
}

export async function appReportsByEvent(eventId: string) {
  return sql()<
    {
      id: string;
      athlete_id: string | null;
      identity_status: string;
      source_environment: string;
      claimed_source_environment: string | null;
    }[]
  >`
    select id, athlete_id, identity_status, source_environment,
      provenance->>'claimedSourceEnvironment' as claimed_source_environment
    from app_reports where event_id = ${eventId}
  `;
}

export async function externalIdentities(athleteId: string, sourceApp: string) {
  return sql()<{ external_athlete_id: string; status: string; disconnected_at: Date | null }[]>`
    select external_athlete_id, status, disconnected_at from athlete_external_identities
    where athlete_id = ${athleteId} and source_app = ${sourceApp} order by created_at
  `;
}
