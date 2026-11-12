/**
 * Read-only persistence probes for the P3 QA browser matrix.
 *
 * A journey passes only when the write it drove through the UI is in the
 * database behind the server, so the specs read rows directly. The client
 * connects only to a local disposable database or to the verified P3 QA Neon
 * branch database. It never writes; every mutation goes through the app.
 */
import postgres from "postgres";
import { isEligibleTop25Program } from "../../src/lib/college-universe/matcher-adapter";
import {
  GOVERNING_BODIES,
  INSTITUTION_STATUSES,
  PROGRAM_STATUSES,
  type CollegeAthleticProgramRecord,
  type CollegeInstitutionRecord,
  type GoverningBody,
  type InstitutionStatus,
  type ProgramStatus,
} from "../../src/lib/college-universe/types";
import { p3QaDatabaseUrlFailure } from "../../src/lib/ops/p3-qa-upgrade";
import { loadTestingEnv } from "./authenticated-acceptance";

let client: postgres.Sql | null = null;

export function p3QaDatabaseFailure(databaseUrl: string | undefined): string | null {
  return p3QaDatabaseUrlFailure(databaseUrl);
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
  full_name: string;
  role: string;
  active_athlete_id: string | null;
};

export async function userByEmail(email: string): Promise<UserRow | null> {
  const rows = await sql()<UserRow[]>`
    select id, email, full_name, role, active_athlete_id from users where lower(email) = lower(${email})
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

export async function activeRelationshipEmails(
  athleteId: string,
): Promise<Array<{ email: string; relationship_type: string }>> {
  return sql()<Array<{ email: string; relationship_type: string }>>`
    select u.email, r.relationship_type from athlete_user_relationships r
    join users u on u.id = r.user_id
    where r.athlete_id = ${athleteId} and r.status = 'active' order by r.created_at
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

export async function autopilotActionDetail(actionId: string) {
  const rows = await sql()<
    {
      status: string;
      approval_status: string | null;
      human_review_required: boolean;
      athlete_id: string;
      reviewed_by: string | null;
      reviewed_at: Date | null;
      completed_at: Date | null;
      action_key: string;
    }[]
  >`
    select status, approval_status, human_review_required, athlete_id,
      reviewed_by, reviewed_at, completed_at, action_key
    from autopilot_actions where id = ${actionId}
  `;
  return rows[0] ?? null;
}

export async function reviewEventsFor(entityId: string) {
  return sql()<{ event_type: string; reviewer_label: string | null; created_at: Date }[]>`
    select event_type, reviewer_label, created_at
    from review_events
    where entity_id = ${entityId}
    order by created_at
  `;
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

export type PersistedBoardTarget = {
  id: string;
  rank: number;
  board_type: string;
  organization_name: string;
  canonical_program_id: string | null;
};

export async function persistedBoardTargets(sessionId: string): Promise<PersistedBoardTarget[]> {
  return sql()<PersistedBoardTarget[]>`
    select id, rank, board_type, organization_name,
      raw_safe_json->>'canonicalProgramId' as canonical_program_id
    from recruiting_board_targets
    where session_id = ${sessionId}
    order by case board_type when 'best_25' then 0 else 1 end, rank
  `;
}

type RecommendationPolicyRow = {
  program_id: string;
  program_public_key: string;
  program_name: string;
  normalized_program_name: string;
  institution_id: string;
  sport: string;
  gender_category: string;
  designation: string;
  governing_body: string;
  division: string | null;
  subdivision: string | null;
  conference: string | null;
  program_status: string;
  verification_status: string;
  program_published: boolean;
  program_verified_at: Date | null;
  institution_public_key: string;
  official_name: string;
  normalized_name: string;
  institution_status: string;
  country: string;
  state: string | null;
  institution_published: boolean;
};

function oneOf<T extends string>(values: readonly T[], value: string, fallback: T): T {
  return (values as readonly string[]).includes(value) ? (value as T) : fallback;
}

function programFromPolicyRow(row: RecommendationPolicyRow): CollegeAthleticProgramRecord {
  return {
    id: row.program_id,
    publicKey: row.program_public_key,
    programName: row.program_name,
    normalizedProgramName: row.normalized_program_name,
    institutionId: row.institution_id,
    sport: row.sport,
    genderCategory: row.gender_category,
    designation: row.designation,
    governingBody: oneOf<GoverningBody>(GOVERNING_BODIES, row.governing_body, "unknown"),
    division: row.division,
    subdivision: row.subdivision,
    conference: row.conference,
    programStatus: oneOf<ProgramStatus>(PROGRAM_STATUSES, row.program_status, "inactive"),
    announcedStartSeason: null,
    lastCompetitionSeason: null,
    officialAthleticsUrl: null,
    sportPageUrl: null,
    staffPageUrl: null,
    rosterPageUrl: null,
    schedulePageUrl: null,
    recruitingQuestionnaireUrl: null,
    verificationStatus: row.verification_status,
    isPublished: row.program_published,
    lastVerifiedAt: row.program_verified_at ? row.program_verified_at.toISOString() : null,
  };
}

function institutionFromPolicyRow(row: RecommendationPolicyRow): CollegeInstitutionRecord {
  return {
    id: row.institution_id,
    publicKey: row.institution_public_key,
    ipedsUnitid: null,
    scorecardId: null,
    opeid: null,
    federalSchoolCode: null,
    officialName: row.official_name,
    normalizedName: row.normalized_name,
    institutionType: null,
    ownershipControl: null,
    degreeLevels: [],
    accreditationStatus: null,
    city: null,
    state: row.state,
    zipCode: null,
    country: row.country,
    latitude: null,
    longitude: null,
    officialWebsite: null,
    admissionsUrl: null,
    financialAidUrl: null,
    academicProgramUrl: null,
    institutionStatus: oneOf<InstitutionStatus>(
      INSTITUTION_STATUSES,
      row.institution_status,
      "unknown",
    ),
    studentPopulation: null,
    campusEnvironment: null,
    predominantDegree: null,
    avgNetPrice: null,
    completionRate: null,
    retentionRate: null,
    intendedMajors: [],
    legacySchoolId: null,
    isPublished: row.institution_published,
    lastVerifiedAt: null,
  };
}

/**
 * Program ids that exist in the QA catalog and currently pass
 * `isEligibleTop25Program`. A stored id that is missing or ineligible is omitted.
 */
export async function canonicalProgramsMeetingRecommendationPolicy(
  programIds: readonly string[],
): Promise<string[]> {
  const unique = [...new Set(programIds.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return [];
  const db = sql();
  const rows = await db<RecommendationPolicyRow[]>`
    select
      p.id as program_id,
      p.public_key as program_public_key,
      p.program_name,
      p.normalized_program_name,
      p.institution_id,
      p.sport,
      p.gender_category,
      p.designation,
      p.governing_body,
      p.division,
      p.subdivision,
      p.conference,
      p.program_status,
      p.verification_status,
      p.is_published as program_published,
      p.last_verified_at as program_verified_at,
      i.public_key as institution_public_key,
      i.official_name,
      i.normalized_name,
      i.institution_status,
      i.country,
      i.state,
      i.is_published as institution_published
    from college_universe_athletic_programs p
    join college_universe_institutions i on i.id = p.institution_id
    where p.id in ${db(unique)}
  `;
  return rows
    .filter((row) => isEligibleTop25Program(programFromPolicyRow(row), institutionFromPolicyRow(row)))
    .map((row) => row.program_id);
}

export async function externalIdentities(athleteId: string, sourceApp: string) {
  return sql()<{ external_athlete_id: string; status: string; disconnected_at: Date | null }[]>`
    select external_athlete_id, status, disconnected_at from athlete_external_identities
    where athlete_id = ${athleteId} and source_app = ${sourceApp} order by created_at
  `;
}

export type ProofSprintCaseRow = {
  id: string;
  status: string;
  payment_status: string;
  price_cents: number | null;
  deposit_amount_cents: number | null;
  offline_payment_note: string | null;
  metadata: { launchFulfillment?: Record<string, unknown> } & Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
};

export async function proofSprintCases(athleteId: string): Promise<ProofSprintCaseRow[]> {
  return sql()<ProofSprintCaseRow[]>`
    select id, status, payment_status, price_cents, deposit_amount_cents,
      offline_payment_note, metadata, created_at, updated_at
    from founding_athlete_packages
    where athlete_id = ${athleteId} and package_key = 'founding-athlete-proof-sprint'
    order by created_at
  `;
}

/** Every Proof Sprint case on the QA database, for reconciling operator metrics. */
export async function allProofSprintCases(): Promise<Array<ProofSprintCaseRow & { athlete_id: string }>> {
  return sql()<Array<ProofSprintCaseRow & { athlete_id: string }>>`
    select id, athlete_id, status, payment_status, price_cents, deposit_amount_cents,
      offline_payment_note, metadata, created_at, updated_at
    from founding_athlete_packages
    where package_key = 'founding-athlete-proof-sprint'
    order by id
  `;
}

export async function firstBoardSession(
  athleteId: string,
): Promise<{ id: string; created_at: Date } | null> {
  const rows = await sql()<{ id: string; created_at: Date }[]>`
    select id, created_at from recruiting_board_sessions
    where athlete_id = ${athleteId} order by created_at limit 1
  `;
  return rows[0] ?? null;
}

export async function currentConsentTimes(userId: string): Promise<Date[]> {
  const rows = await sql()<{ created_at: Date }[]>`
    select created_at from consent_records where user_id = ${userId} order by created_at
  `;
  return rows.map((row) => row.created_at);
}
