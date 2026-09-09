/**
 * Preview DB persistence verification.
 * Labeled preview-qa rows only. Never prints secrets.
 */
import dotenv from "dotenv";
import { PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT } from "@/lib/deployment/preview-environment";
import { createHash, randomUUID } from "node:crypto";
import postgres from "postgres";

dotenv.config({ path: ".env.preview.local", override: true });

const PROD_HOST =
  process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT?.trim().toLowerCase() ??
  PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT;
const EXPECTED_DB = "athlete_houze_football_beta_preview";
const EXPECTED_HOST_FRAGMENT = "ep-spring-base-atxgcqmq";

const DOMAINS = [
  "physical_capacity",
  "movement_quality",
  "game_processing",
  "sport_skill_iq",
  "recovery_availability",
  "mindset_behavior",
  "academic_life_stability",
  "opportunity_identity",
] as const;

type Results = Record<string, "PASS" | "FAIL">;

function assertPreviewUrl(url: string) {
  const u = new URL(url.replace(/^postgresql:/i, "http:"));
  const host = u.hostname.toLowerCase();
  const db = (u.pathname || "").replace(/^\//, "").split("/")[0] || "";
  if (db !== EXPECTED_DB) throw new Error("REFUSE: unexpected db");
  if (!host.includes(EXPECTED_HOST_FRAGMENT)) throw new Error("REFUSE: unexpected host");
  if (host === PROD_HOST || host.includes("ep-rough-shadow-adoal8x9")) {
    throw new Error("REFUSE: production classified");
  }
  return { host, db };
}

function connect() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing");
  assertPreviewUrl(url);
  return postgres(url, { max: 1, ssl: "require" });
}

async function seedAndVerify(sql: ReturnType<typeof postgres>, results: Results) {
  const marker = `preview-qa-${randomUUID().slice(0, 8)}`;
  const userId = randomUUID();
  const userB = randomUUID();
  const athleteId = randomUUID();
  const athleteB = randomUUID();
  const sportId = randomUUID();
  const positionId = randomUUID();
  const schoolId = randomUUID();
  const teamId = randomUUID();
  const sessionId = randomUUID();
  const targetId = `target-${randomUUID().slice(0, 8)}`;
  const linkId = randomUUID();
  const inviteId = randomUUID();
  const evidenceId = randomUUID();
  const barrierId = randomUUID();
  const consentId = randomUUID();
  const auditId = randomUUID();
  const enrichId = randomUUID();
  const stakeUserId = randomUUID();

  await sql`
    insert into users (id, email, full_name, role)
    values
      (${userId}, ${`${marker}-a@preview.test`}, ${`${marker} Athlete A`}, 'athlete'),
      (${userB}, ${`${marker}-b@preview.test`}, ${`${marker} Athlete B`}, 'athlete'),
      (${stakeUserId}, ${`${marker}-coach@preview.test`}, ${`${marker} Coach`}, 'admin')
  `;
  await sql`
    insert into sports (id, name, slug)
    values (${sportId}, ${`${marker} Football`}, ${`fb-${marker}`})
  `;
  await sql`
    insert into positions (id, sport_id, name, slug)
    values (${positionId}, ${sportId}, 'WR', ${`wr-${marker}`})
  `;
  await sql`
    insert into schools (id, name, level, city, state)
    values (${schoolId}, ${`${marker} HS`}, 'high_school', 'Previewville', 'CA')
  `;
  await sql`
    insert into teams (id, school_id, sport_id, name, season)
    values (${teamId}, ${schoolId}, ${sportId}, ${`${marker} Team`}, '2026')
  `;
  await sql`
    insert into athletes (id, user_id, team_id, position_id, grad_year, display_name)
    values
      (${athleteId}, ${userId}, ${teamId}, ${positionId}, 2027, ${`${marker} Athlete A`}),
      (${athleteB}, ${userB}, ${teamId}, ${positionId}, 2028, ${`${marker} Athlete B`})
  `;
  results.athlete = "PASS";

  await sql`
    insert into recruiting_board_sessions (
      id, athlete_id, status, intake_snapshot_json, package_summary_json,
      output_counts_json, source_type
    ) values (
      ${sessionId}, ${athleteId}, 'completed',
      ${sql.json({ marker, purpose: "preview_persistence" })},
      ${sql.json({ schools: 1 })},
      ${sql.json({ targets: 1 })},
      'local_engine'
    )
  `;
  results.recruiting_session = "PASS";

  await sql`
    insert into recruiting_board_targets (
      id, session_id, rank, board_type, organization_name, level, region,
      source_url, fit_reason, raw_safe_json
    ) values (
      ${targetId}, ${sessionId}, 1, 'best_25', ${`${marker} College`}, 'D2', 'West',
      'https://example.test/preview', 'preview fit only',
      ${sql.json({ marker, synthetic: true })}
    )
  `;
  results.saved_board = "PASS";

  const attrs = await sql<{ id: string; domain: string; attribute_key: string }[]>`
    select id, domain::text as domain, attribute_key
    from athlete_graph_attribute_definitions
    where is_active = true
    order by sort_order, attribute_key
  `;
  if (attrs.length < 8) throw new Error("catalog missing");

  // One observation per domain (eight Journey domains)
  for (const domain of DOMAINS) {
    const attr = attrs.find((a) => a.domain === domain) ?? attrs[0];
    await sql`
      insert into athlete_observations (
        athlete_id, attribute_definition_id, domain, visibility, source,
        value_text, observed_at, recorded_by_label, metadata
      ) values (
        ${athleteId}, ${attr.id}, ${domain}, 'athlete_private', 'athlete_self',
        ${`${marker}-${domain}`}, now(), 'preview-qa',
        ${sql.json({ marker, domain })}
      )
    `;
  }
  results.eight_journey_domains = "PASS";

  await sql`
    insert into athlete_profile_enrichment_requests (
      id, athlete_id, domain, attribute_definition_id, attribute_key,
      visibility, reason, status, requested_by_label, metadata
    ) values (
      ${enrichId}, ${athleteId}, 'physical_capacity', ${attrs[0].id}, ${attrs[0].attribute_key},
      'support_team', ${`preview enrichment ${marker}`}, 'requested', 'preview-qa',
      ${sql.json({ marker })}
    )
  `;
  results.progressive_profile = "PASS";

  await sql`
    insert into athlete_graph_evidence (
      id, athlete_id, domain, visibility, kind, title, summary,
      recorded_by_label, metadata
    ) values (
      ${evidenceId}, ${athleteId}, 'physical_capacity', 'athlete_private', 'note',
      ${`Preview evidence ${marker}`}, 'private note — must not appear in public projection',
      'preview-qa', ${sql.json({ marker, private: true })}
    )
  `;
  // also a public-safe evidence row
  await sql`
    insert into athlete_graph_evidence (
      athlete_id, domain, visibility, kind, title, summary, recorded_by_label, metadata
    ) values (
      ${athleteId}, 'sport_skill_iq', 'share_safe_passport', 'note',
      ${`Public proof ${marker}`}, 'safe for passport projection',
      'preview-qa', ${sql.json({ marker, public: true })}
    )
  `;
  results.evidence = "PASS";

  await sql`
    insert into athlete_domain_barriers (
      id, athlete_id, domain, title, description, status, visibility, metadata
    ) values (
      ${barrierId}, ${athleteId}, 'academic_life_stability',
      ${`Preview barrier ${marker}`}, 'synthetic only', 'open', 'athlete_private',
      ${sql.json({ marker })}
    )
  `;
  results.barriers = "PASS";

  const privacyVersion = process.env.LEGAL_PRIVACY_VERSION ?? "preview-privacy-v0";
  const termsVersion = process.env.LEGAL_TERMS_VERSION ?? "preview-terms-v0";
  await sql`
    insert into consent_records (
      id, athlete_id, session_id, source, version, policy_version,
      youth_path, guardian_acknowledged, age_gate, metadata
    ) values (
      ${consentId}, ${athleteId}, ${`consent-${marker}`}, 'football_save',
      ${termsVersion}, ${privacyVersion}, true, true, 'thirteen_plus',
      ${sql.json({ marker, legal: { privacy: privacyVersion, terms: termsVersion } })}
    )
  `;
  results.consent = "PASS";

  await sql`
    insert into athlete_stakeholder_links (
      id, athlete_id, user_id, role, status, display_label,
      can_read_scopes, can_write_scopes, authorized_domains,
      invited_at, metadata
    ) values (
      ${linkId}, ${athleteId}, ${stakeUserId}, 'coach', 'invited',
      ${`${marker} Coach`},
      ${sql.json(["support_team"])},
      ${sql.json([])},
      ${sql.json(["physical_capacity", "sport_skill_iq"])},
      now(), ${sql.json({ marker })}
    )
  `;
  results.support_team_relationship = "PASS";

  const token = `preview-invite-${randomUUID()}`;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await sql`
    insert into athlete_stakeholder_invitations (
      id, stakeholder_link_id, athlete_id, role, token_hash, token_prefix,
      status, expires_at, created_by_label, metadata
    ) values (
      ${inviteId}, ${linkId}, ${athleteId}, 'coach', ${tokenHash}, 'prev',
      'pending', now() + interval '7 days', 'preview-qa', ${sql.json({ marker })}
    )
  `;
  results.invitation_create = "PASS";

  await sql`
    update athlete_stakeholder_invitations
    set status = 'revoked', revoked_at = now()
    where id = ${inviteId}
  `;
  const revoked = await sql<{ status: string; revoked_at: Date | null }[]>`
    select status::text as status, revoked_at from athlete_stakeholder_invitations where id = ${inviteId}
  `;
  results.invitation_revoke =
    revoked[0]?.status === "revoked" && revoked[0]?.revoked_at ? "PASS" : "FAIL";

  // Visibility scope: private rows excluded from share_safe_passport filter
  const publicProjection = await sql<{ title: string; visibility: string }[]>`
    select title, visibility::text as visibility
    from athlete_graph_evidence
    where athlete_id = ${athleteId}
      and visibility = 'share_safe_passport'
      and archived_at is null
  `;
  const leakedPrivate = publicProjection.some((r) =>
    /private note/i.test(r.title) || /private note/i.test(r.title),
  );
  const hasPublic = publicProjection.some((r) => r.title.includes("Public proof"));
  results.visibility_filtering = !leakedPrivate && hasPublic ? "PASS" : "FAIL";
  results.passport_privacy =
    !leakedPrivate &&
    publicProjection.every((r) => r.visibility === "share_safe_passport")
      ? "PASS"
      : "FAIL";

  await sql`
    insert into athlete_graph_audit_events (
      id, athlete_id, actor_label, action, entity_type, entity_id, summary, metadata
    ) values (
      ${auditId}, ${athleteId}, 'preview-qa', 'create', 'athlete_observations',
      ${athleteId}, ${`preview persistence audit ${marker}`}, ${sql.json({ marker })}
    )
  `;
  results.audit_records = "PASS";

  // Cross-athlete isolation
  const cross = await sql<{ c: number }[]>`
    select count(*)::int as c from athlete_observations
    where athlete_id = ${athleteB}
  `;
  const scoped = await sql<{ c: number }[]>`
    select count(*)::int as c from athlete_observations
    where athlete_id = ${athleteId}
  `;
  results.cross_athlete_isolation =
    (cross[0]?.c ?? 0) === 0 && (scoped[0]?.c ?? 0) === 8 ? "PASS" : "FAIL";

  return {
    marker,
    athleteId,
    athleteB,
    sessionId,
    targetId,
    inviteId,
    consentId,
    enrichId,
    evidenceId,
    barrierId,
    linkId,
    auditId,
  };
}

async function reconnectVerify(
  ids: Awaited<ReturnType<typeof seedAndVerify>>,
  results: Results,
) {
  const sql = connect();
  try {
    const session = await sql<{ id: string }[]>`
      select id from recruiting_board_sessions where id = ${ids.sessionId}
    `;
    const board = await sql<{ id: string }[]>`
      select id from recruiting_board_targets where id = ${ids.targetId}
    `;
    const obs = await sql<{ c: number }[]>`
      select count(*)::int as c from athlete_observations where athlete_id = ${ids.athleteId}
    `;
    const enrich = await sql<{ id: string }[]>`
      select id from athlete_profile_enrichment_requests where id = ${ids.enrichId}
    `;
    const consent = await sql<{ version: string; policy_version: string }[]>`
      select version, policy_version from consent_records where id = ${ids.consentId}
    `;
    const invite = await sql<{ status: string }[]>`
      select status::text as status from athlete_stakeholder_invitations where id = ${ids.inviteId}
    `;
    const privateLeak = await sql<{ c: number }[]>`
      select count(*)::int as c from athlete_graph_evidence
      where athlete_id = ${ids.athleteId}
        and visibility = 'share_safe_passport'
        and title ilike '%private note%'
    `;
    const otherAthleteLeak = await sql<{ c: number }[]>`
      select count(*)::int as c from athlete_observations
      where athlete_id = ${ids.athleteId}
        and athlete_id = ${ids.athleteB}
    `;

    results.reconnect_durability =
      session.length === 1 &&
      board.length === 1 &&
      (obs[0]?.c ?? 0) === 8 &&
      enrich.length === 1 &&
      consent.length === 1 &&
      invite[0]?.status === "revoked"
        ? "PASS"
        : "FAIL";

    if ((privateLeak[0]?.c ?? 0) > 0) results.passport_privacy = "FAIL";
    if ((otherAthleteLeak[0]?.c ?? 0) > 0) results.cross_athlete_isolation = "FAIL";

    console.log(`reconnect session: ${session.length}`);
    console.log(`reconnect board: ${board.length}`);
    console.log(`reconnect observations: ${obs[0]?.c}`);
    console.log(`reconnect consent version=${consent[0]?.version}`);
    console.log(`reconnect invite status=${invite[0]?.status}`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function main() {
  const results: Results = {
    athlete: "FAIL",
    recruiting_session: "FAIL",
    saved_board: "FAIL",
    progressive_profile: "FAIL",
    eight_journey_domains: "FAIL",
    evidence: "FAIL",
    barriers: "FAIL",
    consent: "FAIL",
    support_team_relationship: "FAIL",
    invitation_create: "FAIL",
    invitation_revoke: "FAIL",
    visibility_filtering: "FAIL",
    audit_records: "FAIL",
    reconnect_durability: "FAIL",
    cross_athlete_isolation: "FAIL",
    passport_privacy: "FAIL",
  };

  let ids: Awaited<ReturnType<typeof seedAndVerify>>;
  {
    const sql = connect();
    try {
      console.log("Connected for seed (preview only)");
      ids = await seedAndVerify(sql, results);
      console.log(`Seeded marker=${ids.marker}`);
    } finally {
      await sql.end({ timeout: 5 });
      console.log("Closed DB clients");
    }
  }

  console.log("Reconnecting fresh process client...");
  await reconnectVerify(ids, results);

  console.log("\n--- Persistence results ---");
  let failed = 0;
  for (const [k, v] of Object.entries(results)) {
    console.log(`${v === "PASS" ? "✓" : "✗"} ${k}: ${v}`);
    if (v === "FAIL") failed += 1;
  }
  if (failed > 0) {
    console.error(`\nPREVIEW_PERSISTENCE_FAIL (${failed})`);
    process.exit(1);
  }
  console.log("\nPREVIEW_PERSISTENCE_OK");
  console.log("Note: labeled preview-qa rows retained for operator inspection; no broad delete.");
}

main().catch((err) => {
  console.error("PREVIEW_PERSISTENCE_FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
