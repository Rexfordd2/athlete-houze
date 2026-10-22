/**
 * Classify legacy football reconciliation exceptions against official sources
 * already in the isolated QA college universe.
 *
 *   npx tsx scripts/resolve-legacy-football-exceptions.ts --p3-qa
 *   npx tsx scripts/resolve-legacy-football-exceptions.ts --p3-qa --apply
 *
 * Dry-run is the default. --apply links a legacy row only when one imported
 * NCAA, EADA, or reviewed official program already represents it. Uncertain
 * rows are flagged and left open. No program or institution rows are created.
 * Never prints DATABASE_URL or athlete identifiers.
 */
import Module from "node:module";
import { writeFileSync } from "node:fs";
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
      `REFUSE: legacy resolution is not the isolated QA database (${parsed.hostname.split(".")[0]}/${database || "none"})`,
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
  if (!process.argv.includes("--p3-qa")) {
    throw new Error("REFUSE: pass --p3-qa");
  }
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing");
  assertP3QaCatalogTarget(url);
  const apply = process.argv.includes("--apply");

  const postgres = (await import("postgres")).default;
  const { classifyLegacyFootballException, legacyExclusionReason } = await import(
    "../src/lib/college-universe/legacy-exception-resolution"
  );
  const { isEligibleTop25Program } = await import("../src/lib/college-universe/matcher-adapter");
  const { normalizeInstitutionName } = await import("../src/lib/college-universe/identity");

  const sql = postgres(url, { max: 1, ssl: "require", connect_timeout: 30 });
  try {
    const counts = async () =>
      sql<CountRow[]>`
        select
          (select count(*)::int from users) as users,
          (select count(*)::int from athletes) as athletes,
          (select count(*)::int from drizzle.__drizzle_migrations) as journal,
          (select count(*)::int from college_universe_institutions) as institutions,
          (select count(*)::int from college_universe_athletic_programs) as programs,
          (select count(*)::int from college_universe_reconciliation_exceptions) as exceptions
      `;
    const before = (await counts())[0];
    if (!before) throw new Error("QA counts missing");

    const institutions = await sql<
      {
        id: string;
        official_name: string;
        normalized_name: string;
        state: string | null;
        official_website: string | null;
        is_published: boolean;
        institution_status: string;
      }[]
    >`
      select id, official_name, normalized_name, state, official_website, is_published, institution_status
      from college_universe_institutions
    `;
    const programs = await sql<
      {
        id: string;
        institution_id: string;
        program_name: string;
        normalized_program_name: string;
        is_published: boolean;
        sport: string;
        governing_body: string;
        program_status: string;
        verification_status: string;
        official_athletics_url: string | null;
        sport_page_url: string | null;
        source_providers: string[];
      }[]
    >`
      select
        p.id,
        p.institution_id,
        p.program_name,
        p.normalized_program_name,
        p.is_published,
        p.sport,
        p.governing_body,
        p.program_status,
        p.verification_status,
        p.official_athletics_url,
        p.sport_page_url,
        array_remove(
          coalesce(array_agg(distinct s.source_provider), '{}') || array[p.source_provider],
          null
        ) as source_providers
      from college_universe_athletic_programs p
      left join college_universe_athletic_program_sources s on s.athletic_program_id = p.id
      where p.sport = 'football'
      group by p.id
    `;
    const exceptions = await sql<
      {
        id: string;
        exception_kind: string;
        title: string;
        detail: string;
        provider: string | null;
        source_url: string | null;
        status: string;
        payload_json: Record<string, unknown>;
      }[]
    >`
      select id, exception_kind, title, detail, provider, source_url, status, payload_json
      from college_universe_reconciliation_exceptions
      order by exception_kind, title
    `;
    const exceptionRows = exceptions.map((row) => ({
      id: row.id,
      exceptionKind: row.exception_kind,
      title: row.title,
      detail: row.detail,
      provider: row.provider,
      sourceUrl: row.source_url,
      status: row.status,
      payload: row.payload_json ?? {},
    }));
    const manifests = await sql<
      { provider: string; dataset_name: string; status: string; unresolved_records: number | null }[]
    >`
      select provider, dataset_name, status, unresolved_records
      from college_universe_coverage_manifests
      order by provider, dataset_name
    `;
    const targets = await sql<
      {
        organization_name: string;
        level: string;
        board_type: string;
        state: string | null;
        verification: string | null;
      }[]
    >`
      select
        organization_name,
        level,
        board_type,
        state,
        raw_safe_json->>'verification_status' as verification
      from recruiting_board_targets
    `;

    const institutionById = new Map(institutions.map((row) => [row.id, row]));
    const resolutionPrograms = programs.map((row) => ({
      id: row.id,
      institutionId: row.institution_id,
      isPublished: row.is_published,
      sport: row.sport,
      officialAthleticsUrl: row.official_athletics_url,
      sportPageUrl: row.sport_page_url,
      sourceProviders: row.source_providers ?? [],
    }));
    const resolutionInstitutions = institutions.map((row) => ({
      id: row.id,
      officialName: row.official_name,
      normalizedName: row.normalized_name,
      state: row.state,
      officialWebsite: row.official_website,
    }));

    const eligibleNames = new Set<string>();
    let eligiblePrograms = 0;
    for (const program of programs) {
      const institution = institutionById.get(program.institution_id);
      if (!institution) continue;
      const eligible = isEligibleTop25Program(
        {
          isPublished: program.is_published,
          sport: program.sport,
          governingBody: program.governing_body,
          programStatus: program.program_status,
          verificationStatus: program.verification_status,
        } as never,
        {
          isPublished: institution.is_published,
          institutionStatus: institution.institution_status,
        } as never,
      );
      if (!eligible) continue;
      eligiblePrograms += 1;
      eligibleNames.add(program.normalized_program_name);
      eligibleNames.add(institution.normalized_name);
      eligibleNames.add(normalizeInstitutionName(institution.official_name));
      eligibleNames.add(normalizeInstitutionName(program.program_name));
    }

    const legacy = exceptionRows.filter((row) => row.exceptionKind === "unresolved_legacy_football");
    const blocked = exceptionRows.filter((row) => row.exceptionKind === "governing_body_source_blocked");
    const classified = legacy.map((row) => {
      const payload = row.payload;
      const resolution = classifyLegacyFootballException(
        {
          title: String(payload.legacyName ?? row.title),
          state: typeof payload.legacyState === "string" ? payload.legacyState : null,
          athleticsUrl: typeof payload.athleticsUrl === "string" ? payload.athleticsUrl : row.sourceUrl,
        },
        resolutionInstitutions,
        resolutionPrograms,
      );
      return { row, resolution, reason: legacyExclusionReason(resolution) };
    });

    const byOutcome: Record<string, number> = {};
    for (const item of classified) {
      const key =
        item.resolution.outcome === "ambiguous"
          ? `ambiguous:${item.resolution.reason}`
          : item.resolution.outcome;
      byOutcome[key] = (byOutcome[key] ?? 0) + 1;
    }

    const eligibleInstitutionIds = new Set(
      programs
        .filter((program) => {
          const institution = institutionById.get(program.institution_id);
          if (!institution) return false;
          return isEligibleTop25Program(
            {
              isPublished: program.is_published,
              sport: program.sport,
              governingBody: program.governing_body,
              programStatus: program.program_status,
              verificationStatus: program.verification_status,
            } as never,
            {
              isPublished: institution.is_published,
              institutionStatus: institution.institution_status,
            } as never,
          );
        })
        .map((program) => program.institution_id),
    );
    const eligibleResolutionInstitutions = resolutionInstitutions.filter((row) =>
      eligibleInstitutionIds.has(row.id),
    );
    const eligibleResolutionPrograms = resolutionPrograms.filter((row) =>
      eligibleInstitutionIds.has(row.institutionId),
    );
    const targetSummary = {
      total: targets.length,
      exactEligible: 0,
      uniqueAliasOfEligible: 0,
      notInEligibleSet: 0,
      aliasNames: [] as string[],
      unmatchedNames: [] as string[],
    };
    for (const target of targets) {
      const key = normalizeInstitutionName(target.organization_name);
      if (eligibleNames.has(key)) {
        targetSummary.exactEligible += 1;
        continue;
      }
      const alias = classifyLegacyFootballException(
        { title: target.organization_name, state: target.state, athleticsUrl: null },
        eligibleResolutionInstitutions,
        eligibleResolutionPrograms,
      );
      if (alias.outcome === "covered_by_official_program") {
        targetSummary.uniqueAliasOfEligible += 1;
        targetSummary.aliasNames.push(target.organization_name);
      } else {
        const published = classifyLegacyFootballException(
          { title: target.organization_name, state: target.state, athleticsUrl: null },
          resolutionInstitutions,
          resolutionPrograms,
        );
        targetSummary.notInEligibleSet += 1;
        targetSummary.unmatchedNames.push(
          published.outcome === "covered_by_official_program"
            ? `${target.organization_name} (published official program is not recommendation-eligible)`
            : `${target.organization_name} (${published.outcome})`,
        );
      }
    }

    const report = {
      apply,
      preservedBefore: before,
      legacyExceptions: legacy.length,
      blockedAssociationExceptions: blocked.length,
      otherExceptions: exceptionRows.length - legacy.length - blocked.length,
      byOutcome,
      covered: classified
        .filter((item) => item.resolution.outcome === "covered_by_official_program")
        .map((item) => ({
          title: item.row.title,
          method: item.resolution.outcome === "covered_by_official_program" ? item.resolution.method : "",
          officialName:
            item.resolution.outcome === "covered_by_official_program"
              ? institutionById.get(item.resolution.institutionId)?.official_name ?? ""
              : "",
          officialSources:
            item.resolution.outcome === "covered_by_official_program"
              ? item.resolution.officialSources
              : [],
        })),
      excluded: classified
        .filter((item) => item.resolution.outcome !== "covered_by_official_program")
        .map((item) => ({
          title: item.row.title,
          state: typeof item.row.payload.legacyState === "string" ? item.row.payload.legacyState : null,
          outcome: item.resolution.outcome,
          reason: item.reason,
        })),
      blocked: blocked.map((row) => ({
        provider: row.provider,
        title: row.title,
        sourceUrl: row.sourceUrl,
        detail: row.detail,
        status: row.status,
      })),
      manifests,
      recommendationEligiblePrograms: eligiblePrograms,
      targets: {
        total: targetSummary.total,
        exactEligible: targetSummary.exactEligible,
        uniqueAliasOfEligible: targetSummary.uniqueAliasOfEligible,
        notInEligibleSet: targetSummary.notInEligibleSet,
        aliasNames: [...new Set(targetSummary.aliasNames)].sort(),
        unmatchedNames: [...new Set(targetSummary.unmatchedNames)].sort(),
      },
    };

    if (apply) {
      const { createDrizzleCollegeUniverseStore } = await import(
        "../src/lib/college-universe/store-drizzle"
      );
      const store = createDrizzleCollegeUniverseStore();
      let resolved = 0;
      let flagged = 0;
      for (const item of classified) {
        const payload = { ...item.row.payload };
        if (item.resolution.outcome === "covered_by_official_program") {
          payload.resolution = {
            outcome: item.resolution.outcome,
            method: item.resolution.method,
            officialSources: item.resolution.officialSources,
            createdProgram: false,
            reason:
              "This legacy catalog row is already represented by an imported official football program.",
          };
          await store.updateException(item.row.id, {
            status: "resolved",
            institutionId: item.resolution.institutionId,
            programId: item.resolution.programId,
            detail:
              "Legacy catalog row is already represented by an imported official football program. No second program was created.",
            payload,
          });
          resolved += 1;
        } else {
          payload.recommendationImpact = "excluded_uncertain";
          payload.exclusionReason = item.reason;
          await store.updateException(item.row.id, {
            detail: item.reason ?? item.row.detail,
            payload,
          });
          flagged += 1;
        }
      }
      for (const row of blocked) {
        const payload = { ...row.payload };
        payload.recommendationImpact = "blocked_association_feed";
        payload.accessProblem = row.detail;
        await store.updateException(row.id, { payload });
      }
      const after = (await counts())[0];
      const preserved =
        after?.users === before.users &&
        after?.athletes === before.athletes &&
        after?.journal === before.journal &&
        after?.institutions === before.institutions &&
        after?.programs === before.programs &&
        after?.exceptions === before.exceptions;
      if (!preserved) {
        throw new Error("REFUSE: legacy resolution changed QA users, catalog rows, or migration history");
      }
      Object.assign(report, { applied: { resolved, flagged, blockedFlagged: blocked.length }, preservedAfter: after });
    }

    writeFileSync(
      "/opt/cursor/artifacts/catalog-exception-classification.json",
      JSON.stringify(report, null, 2),
    );
    console.log(
      JSON.stringify({
        apply,
        legacyExceptions: report.legacyExceptions,
        blockedAssociationExceptions: report.blockedAssociationExceptions,
        byOutcome: report.byOutcome,
        covered: report.covered.length,
        excluded: report.excluded.length,
        recommendationEligiblePrograms: report.recommendationEligiblePrograms,
        targets: {
          total: report.targets.total,
          exactEligible: report.targets.exactEligible,
          uniqueAliasOfEligible: report.targets.uniqueAliasOfEligible,
          notInEligibleSet: report.targets.notInEligibleSet,
          unmatchedNames: report.targets.unmatchedNames,
        },
        preservedBefore: before,
        applied: "applied" in report ? report.applied : null,
      }),
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "legacy resolution failed";
  console.error(message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[database]"));
  process.exit(1);
});
