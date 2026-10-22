/**
 * Row-level audit of the historical synthetic QA board.
 *
 *   npx tsx scripts/audit-recommendation-eligibility.ts --p3-qa
 *   npx tsx scripts/audit-recommendation-eligibility.ts --p3-qa --apply
 *
 * Dry-run writes the audit and changes nothing. --apply links the Montana Tech
 * exception to the existing EADA program, marks public association feeds as
 * unparsed rather than access-blocked, and inserts one new synthetic session.
 * The historical session is not updated. No program rows are created.
 */
import Module from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import dotenv from "dotenv";

const moduleLoad = Module as unknown as { _load: (...args: unknown[]) => unknown };
const originalLoad = moduleLoad._load;
moduleLoad._load = function (...args: unknown[]) {
  const request = String(args[0] ?? "");
  if (request === "server-only" || request.includes("/server-only/") || request.endsWith("/server-only")) {
    return {};
  }
  return originalLoad.apply(this, args);
};

dotenv.config({ path: ".env.p3-qa.hosted.local" });
if (process.env.DATABASE_URL_UNPOOLED?.trim()) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED.trim();
}
process.env.RECRUITING_BOARD_SESSION_STORE = "db";

const HISTORICAL_SESSION_ID = "a9998e08-4088-446a-8323-204994477e54";
const SYNTHETIC_ATHLETE_ID = "synthetic-recommendation-eligibility-audit";
const MONTANA_EVIDENCE_URL =
  "https://godiggers.com/news/2026/5/29/football-announces-2026-schedule.aspx";

function assertP3QaCatalogTarget(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("REFUSE: college catalog target is not a URL");
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  const refused =
    parsed.hostname.includes("ep-rough-shadow-adoal8x9") ||
    parsed.hostname.includes("-pooler") ||
    database === "neondb" ||
    parsed.hostname !== "ep-rapid-moon-b8fiiy1m.c-14.us-east-1.aws.neon.tech" ||
    database !== "athlete_houze_p3_qa" ||
    process.env.P3_QA_DATABASE_ASSERTION?.trim() !== "confirmed_p3_qa_nonproduction" ||
    process.env.P3_QA_PROJECT_ID?.trim() !== "empty-mountain-92760238" ||
    process.env.P3_QA_BRANCH_ID?.trim() !== "br-jolly-king-b85xxdhs";
  if (refused) {
    throw new Error(
      `REFUSE: recommendation audit is not the isolated QA database (${parsed.hostname.split(".")[0]}/${database || "none"})`,
    );
  }
}

type CountRow = {
  users: number;
  athletes: number;
  journal: number;
  institutions: number;
  programs: number;
  exceptions: number;
};

async function main() {
  if (!process.argv.includes("--p3-qa")) throw new Error("REFUSE: pass --p3-qa");
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing");
  assertP3QaCatalogTarget(url);
  const apply = process.argv.includes("--apply");

  const postgres = (await import("postgres")).default;
  const { getCollegeUniverseStore } = await import("../src/lib/college-universe/get-store");
  const { isEligibleTop25Program } = await import("../src/lib/college-universe/matcher-adapter");
  const {
    applyVerifiedRecommendationPolicy,
    classifyRecommendationTarget,
  } = await import("../src/lib/recruiting-board/recommendation-eligibility");
  const { createSession, loadSession, markSessionCompleted, saveSession } = await import(
    "../src/lib/recruiting-board/session-store"
  );
  const sql = postgres(url, { max: 1, ssl: "require" });

  try {
    const [before] = await sql<CountRow[]>`
      select
        (select count(*)::int from users) as users,
        (select count(*)::int from athletes) as athletes,
        (select count(*)::int from drizzle.__drizzle_migrations) as journal,
        (select count(*)::int from college_universe_institutions) as institutions,
        (select count(*)::int from college_universe_athletic_programs) as programs,
        (select count(*)::int from college_universe_reconciliation_exceptions) as exceptions
    `;
    if (!before) throw new Error("REFUSE: counts missing");
    if (before.journal !== 43) throw new Error(`REFUSE: migration journal is ${before.journal}`);

    const store = getCollegeUniverseStore();
    const pairs = await store.listFootballProgramInstitutionPairs!();
    const institutions = await store.listInstitutions();
    const rows = pairs.map((pair) => ({ program: pair.program, institution: pair.institution }));

    const targets = await sql<
      {
        id: string;
        board_type: string;
        rank: number;
        organization_name: string;
        raw_safe_json: Record<string, unknown>;
      }[]
    >`
      select id, board_type, rank, organization_name, raw_safe_json
      from recruiting_board_targets
      where session_id = ${HISTORICAL_SESSION_ID}
      order by case when board_type = 'best_25' then 0 else 1 end, rank
    `;
    if (targets.length !== 100) {
      throw new Error(`REFUSE: historical board has ${targets.length} targets`);
    }

    const [historical] = await sql<{ intake_snapshot_json: Record<string, unknown>; status: string }[]>`
      select intake_snapshot_json, status
      from recruiting_board_sessions
      where id = ${HISTORICAL_SESSION_ID}
    `;
    if (!historical || historical.status !== "completed") {
      throw new Error("REFUSE: historical session is not the completed board");
    }

    const decisions = targets.map((target) => {
      const decision = classifyRecommendationTarget(target.organization_name, rows, institutions);
      const program =
        decision.outcome === "eligible" || decision.programId
          ? pairs.find((pair) => pair.program.id === decision.programId)
          : undefined;
      return {
        targetId: target.id,
        boardType: target.board_type,
        rank: target.rank,
        organizationName: target.organization_name,
        outcome: decision.outcome,
        reason: decision.outcome === "withheld" ? decision.reason : "verified_program",
        method: decision.outcome === "eligible" ? decision.method : null,
        programId: "programId" in decision ? decision.programId ?? null : null,
        institutionId: "institutionId" in decision ? decision.institutionId ?? null : null,
        verificationStatus: program?.program.verificationStatus ?? null,
        governingBody: program?.program.governingBody ?? null,
        explanation: decision.outcome === "withheld" ? decision.explanation : null,
        policyEligible: program
          ? isEligibleTop25Program(program.program, program.institution)
          : decision.outcome === "eligible"
            ? false
            : null,
      };
    });

    const eligibleDecisions = decisions.filter((row) => row.outcome === "eligible");
    if (eligibleDecisions.some((row) => row.policyEligible !== true || !row.programId)) {
      throw new Error("REFUSE: an eligible decision failed the recommendation policy");
    }
    const byReason: Record<string, number> = {};
    for (const row of decisions) byReason[row.reason] = (byReason[row.reason] ?? 0) + 1;
    const reasonTotal = Object.values(byReason).reduce((sum, value) => sum + value, 0);
    if (reasonTotal !== 100) throw new Error(`REFUSE: audit categories total ${reasonTotal}`);

    const best = targets
      .filter((target) => target.board_type === "best_25")
      .map((target) => ({ ...(target.raw_safe_json as object), id: target.id, organizationName: target.organization_name, athleteId: SYNTHETIC_ATHLETE_ID }));
    const additional = targets
      .filter((target) => target.board_type !== "best_25")
      .map((target) => ({ ...(target.raw_safe_json as object), id: target.id, organizationName: target.organization_name, athleteId: SYNTHETIC_ATHLETE_ID }));
    const applied = applyVerifiedRecommendationPolicy(
      {
        parsedAt: new Date().toISOString(),
        best25Targets: best as never,
        additional75Targets: additional as never,
        outreachDrafts: [],
        missingProof: [],
        pathwaySummary: null,
        targetExpansionReportMd: "",
        readmeWeeklyUseMd: "",
      },
      rows,
      institutions,
    );
    const keptIds = new Set(
      [...applied.package.best25Targets, ...applied.package.additional75Targets].map(
        (target) => target.canonicalProgramId,
      ),
    );
    for (const programId of keptIds) {
      const pair = pairs.find((item) => item.program.id === programId);
      if (!pair || !isEligibleTop25Program(pair.program, pair.institution)) {
        throw new Error("REFUSE: regenerated board contains a program outside the policy");
      }
    }

    const report = {
      historicalSessionId: HISTORICAL_SESSION_ID,
      historicalPreserved: true,
      targetCount: decisions.length,
      categoryCounts: byReason,
      categoryTotal: reasonTotal,
      priorCountNote:
        "The earlier breakdown added 13 source-reported names, 3 ambiguous names, and 2 missing program rows and called that 18 while the unmatched list contained 17. Snow College was in both the source-reported and ambiguous lists. These categories do not overlap. Snow College has one source-reported football program; its Richfield campus and Central Utah Correctional Facility rows have no football program, so the target is withheld as source-reported rather than as an ambiguous football sponsor. Ave Maria and Baker remain ambiguous. Schreiner University and Wiley University have institution rows and no football program row, which means missing from the catalog.",
      verifiedRecommendationCount: applied.package.pathwaySummary?.verifiedRecommendationCount ?? 0,
      withheldCount: applied.package.pathwaySummary?.withheldCount ?? 0,
      eligibilityNote: applied.package.pathwaySummary?.eligibilityNote ?? "",
      rows: decisions,
    };
    mkdirSync("/opt/cursor/artifacts", { recursive: true });
    writeFileSync(
      "/opt/cursor/artifacts/recommendation-eligibility-audit.json",
      JSON.stringify(report, null, 2),
    );

    if (!apply) {
      console.log(
        JSON.stringify({
          dryRun: true,
          categoryCounts: byReason,
          verifiedRecommendationCount: report.verifiedRecommendationCount,
          preserved: before,
        }),
      );
      return;
    }

    const montanaProgram = pairs.find(
      (pair) =>
        pair.institution.officialName === "Montana Technological University" &&
        pair.program.sport === "football",
    );
    if (!montanaProgram || montanaProgram.program.verificationStatus !== "source_reported") {
      throw new Error("REFUSE: Montana Technological University source-reported program was not found");
    }
    const montanaExceptions = await sql<{ id: string; payload_json: Record<string, unknown> }[]>`
      select id, payload_json
      from college_universe_reconciliation_exceptions
      where title ilike '%montana tech%'
    `;
    for (const exception of montanaExceptions) {
      await store.updateException(exception.id, {
        status: "resolved",
        institutionId: montanaProgram.institution.id,
        programId: montanaProgram.program.id,
        detail:
          "Montana Technological University already has an EADA source-reported football program. The official athletics schedule corroborates sponsorship. Highlands College of Montana Tech is a different institution. This is not a finding that football is absent, and it is not a verification upgrade. The program stays out of verified recommendations.",
        payload: {
          ...(exception.payload_json ?? {}),
          createdProgram: false,
          recommendationEligible: false,
          reviewedAlias: "Montana Tech",
          evidenceUrl: MONTANA_EVIDENCE_URL,
        },
      });
    }

    const association = await sql<{ id: string; provider: string | null; payload_json: Record<string, unknown> }[]>`
      select id, provider, payload_json
      from college_universe_reconciliation_exceptions
      where exception_kind = 'governing_body_source_blocked'
        and status = 'open'
    `;
    for (const exception of association) {
      const ncaa = exception.provider === "ncaa";
      await store.updateException(exception.id, {
        detail: ncaa
          ? "The NCAA membership directory HTML is public and has not been parsed into membership rows. Football sponsorship is already imported from the official workbook. This is not an access restriction."
          : "A public HTML or PDF membership source is available and has not been parsed into membership rows. Membership is not football sponsorship, so no football programs were created. This is not an access restriction.",
        payload: {
          ...(exception.payload_json ?? {}),
          accessBlocked: false,
          ingestion: "public_unparsed",
        },
      });
    }
    await sql`
      update college_universe_coverage_manifests
      set status = 'public_unparsed',
          summary_json = coalesce(summary_json, '{}'::jsonb) || jsonb_build_object('accessBlocked', false, 'ingestion', 'public_unparsed'),
          updated_at = now()
      where status = 'blocked'
        and (
          provider in ('naia', 'njcaa', 'cccaa')
          or (provider = 'ncaa' and dataset_name = 'ncaa-directory')
        )
    `;

    const existing = await sql<{ id: string }[]>`
      select id from recruiting_board_sessions
      where athlete_id = ${SYNTHETIC_ATHLETE_ID}
      order by created_at
    `;
    let regeneratedSessionId = existing[0]?.id ?? null;
    if (!regeneratedSessionId) {
      const intake = {
        ...(historical.intake_snapshot_json ?? {}),
        athleteId: SYNTHETIC_ATHLETE_ID,
        athleteNameOptional: "Synthetic Eligibility Audit",
        notes: `Synthetic recommendation eligibility audit. Historical session ${HISTORICAL_SESSION_ID} was preserved.`,
      };
      const created = await createSession(intake as never, { sourceType: "external_engine" });
      await markSessionCompleted(created.id, applied.package);
      const saved = await loadSession(created.id);
      if (!saved) throw new Error("REFUSE: regenerated session did not load");
      saved.engineMode = "external";
      saved.engineStatus = "completed";
      saved.sourceType = "external_engine";
      await saveSession(saved);
      regeneratedSessionId = created.id;
    }

    const [afterTargets] = await sql<{ count: number }[]>`
      select count(*)::int as count
      from recruiting_board_targets
      where session_id = ${HISTORICAL_SESSION_ID}
    `;
    if (afterTargets?.count !== 100) {
      throw new Error("REFUSE: historical board target count changed");
    }
    const regeneratedTargets = await sql<{ canonical: string | null }[]>`
      select raw_safe_json->>'canonicalProgramId' as canonical
      from recruiting_board_targets
      where session_id = ${regeneratedSessionId}
    `;
    if (regeneratedTargets.length === 0) {
      throw new Error("REFUSE: regenerated board is empty");
    }
    for (const target of regeneratedTargets) {
      const pair = pairs.find((item) => item.program.id === target.canonical);
      if (!pair || !isEligibleTop25Program(pair.program, pair.institution)) {
        throw new Error("REFUSE: regenerated target is not a verified program");
      }
    }
    const [after] = await sql<CountRow[]>`
      select
        (select count(*)::int from users) as users,
        (select count(*)::int from athletes) as athletes,
        (select count(*)::int from drizzle.__drizzle_migrations) as journal,
        (select count(*)::int from college_universe_institutions) as institutions,
        (select count(*)::int from college_universe_athletic_programs) as programs,
        (select count(*)::int from college_universe_reconciliation_exceptions) as exceptions
    `;
    const preserved =
      after?.users === before.users &&
      after?.athletes === before.athletes &&
      after?.journal === before.journal &&
      after?.institutions === before.institutions &&
      after?.programs === before.programs &&
      after?.exceptions === before.exceptions;
    if (!preserved) throw new Error("REFUSE: recommendation audit changed catalog or people counts");
    console.log(
      JSON.stringify({
        applied: true,
        regeneratedSessionId,
        regeneratedTargetCount: regeneratedTargets.length,
        historicalTargetCount: afterTargets?.count,
        categoryCounts: byReason,
        preserved: after,
      }),
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "audit failed";
  console.error(message);
  process.exitCode = 1;
});
