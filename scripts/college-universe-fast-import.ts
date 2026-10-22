/**
 * Batched production import for official Scorecard + IPEDS + EADA.
 * Uses postgres.js INSERT ON CONFLICT. Never prints DATABASE_URL.
 */
import Module from "node:module";
const moduleLoad = Module as unknown as { _load: (...args: unknown[]) => unknown };
const originalLoad = moduleLoad._load;
moduleLoad._load = function (...args: unknown[]) {
  if (args[0] === "server-only") return {};
  return originalLoad.apply(this, args);
};
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import postgres from "postgres";
import { iterateScorecardCsvFile } from "../src/lib/college-universe/scorecard-bulk";
import { analyzeIpedsHdCsv } from "../src/lib/college-universe/ipeds-directory";
import { parseEadaInstitutionSheet, eadaFootballProgramDraft } from "../src/lib/college-universe/eada";
import { normalizeInstitutionName, institutionPublicKey, programPublicKey } from "../src/lib/college-universe/identity";
import { reconcileLegacyFootballPrograms } from "../src/lib/college-universe/reconcile-legacy";
import { recordBlockedAssociationSources } from "../src/lib/college-universe/ingest-bulk";
import { buildCollegeCoverageReport } from "../src/lib/college-universe/coverage";
import {
  CCCAA_PAGE,
  EADA_FILE_DOWNLOAD_API,
  NAIA_INSTITUTIONS_PDF,
  NCAA_MEMBERSHIP_PAGE,
  NCAA_SPONSORSHIP_PAGE,
  NJCAA_MEMBERS_PAGE,
  SCORECARD_BULK_URL,
  SCORECARD_RELEASE_DATE,
} from "../src/lib/college-universe/official-sources";
import { COLLEGE_UNIVERSE_IMPORTER_VERSION } from "../src/lib/college-universe/types";
import type { InstitutionDraft } from "../src/lib/college-universe/types";

dotenv.config({ path: ".env.local" });
dotenv.config();

const DOWNLOAD = path.join(process.cwd(), ".data", "college-universe-downloads");

function sha256File(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex").toUpperCase();
}

function toRow(draft: InstitutionDraft, now: Date) {
  return {
    public_key: institutionPublicKey(draft),
    ipeds_unitid: draft.ipedsUnitid ?? null,
    scorecard_id: draft.scorecardId ?? null,
    opeid: draft.opeid ?? null,
    official_name: draft.officialName,
    normalized_name: normalizeInstitutionName(draft.officialName),
    institution_type: draft.institutionType ?? null,
    ownership_control: draft.ownershipControl ?? null,
    degree_levels_json: draft.degreeLevels ?? [],
    accreditation_status: draft.accreditationStatus ?? null,
    city: draft.city ?? null,
    state: draft.state ?? null,
    zip_code: draft.zipCode ?? null,
    country: draft.country ?? "US",
    latitude: draft.latitude ?? null,
    longitude: draft.longitude ?? null,
    official_website: draft.officialWebsite ?? null,
    admissions_url: draft.admissionsUrl ?? null,
    financial_aid_url: draft.financialAidUrl ?? null,
    institution_status: draft.institutionStatus ?? "current",
    student_population: draft.studentPopulation ?? null,
    predominant_degree: draft.predominantDegree ?? null,
    avg_net_price: draft.avgNetPrice ?? null,
    completion_rate: draft.completionRate ?? null,
    retention_rate: draft.retentionRate ?? null,
    is_published: true,
    last_verified_at: now,
    updated_at: now,
  };
}

async function upsertBatch(
  sql: postgres.Sql,
  drafts: InstitutionDraft[],
  now: Date,
): Promise<{ created: number; updated: number }> {
  if (drafts.length === 0) return { created: 0, updated: 0 };
  const rows = drafts.map((draft) => toRow(draft, now));
  const result = await sql`
    insert into college_universe_institutions ${sql(rows)}
    on conflict (public_key) do update set
      official_name = excluded.official_name,
      normalized_name = excluded.normalized_name,
      ipeds_unitid = coalesce(excluded.ipeds_unitid, college_universe_institutions.ipeds_unitid),
      scorecard_id = coalesce(excluded.scorecard_id, college_universe_institutions.scorecard_id),
      opeid = coalesce(excluded.opeid, college_universe_institutions.opeid),
      institution_type = coalesce(excluded.institution_type, college_universe_institutions.institution_type),
      ownership_control = coalesce(excluded.ownership_control, college_universe_institutions.ownership_control),
      degree_levels_json = excluded.degree_levels_json,
      accreditation_status = coalesce(excluded.accreditation_status, college_universe_institutions.accreditation_status),
      city = coalesce(excluded.city, college_universe_institutions.city),
      state = coalesce(excluded.state, college_universe_institutions.state),
      zip_code = coalesce(excluded.zip_code, college_universe_institutions.zip_code),
      latitude = coalesce(excluded.latitude, college_universe_institutions.latitude),
      longitude = coalesce(excluded.longitude, college_universe_institutions.longitude),
      official_website = coalesce(excluded.official_website, college_universe_institutions.official_website),
      admissions_url = coalesce(excluded.admissions_url, college_universe_institutions.admissions_url),
      financial_aid_url = coalesce(excluded.financial_aid_url, college_universe_institutions.financial_aid_url),
      institution_status = coalesce(excluded.institution_status, college_universe_institutions.institution_status),
      student_population = coalesce(excluded.student_population, college_universe_institutions.student_population),
      predominant_degree = coalesce(excluded.predominant_degree, college_universe_institutions.predominant_degree),
      avg_net_price = coalesce(excluded.avg_net_price, college_universe_institutions.avg_net_price),
      completion_rate = coalesce(excluded.completion_rate, college_universe_institutions.completion_rate),
      retention_rate = coalesce(excluded.retention_rate, college_universe_institutions.retention_rate),
      last_verified_at = excluded.last_verified_at,
      updated_at = excluded.updated_at
    returning (xmax = 0) as created
  `;
  const created = result.filter((row) => row.created).length;
  return { created, updated: result.length - created };
}

async function writeManifest(
  sql: postgres.Sql,
  input: {
    provider: string;
    datasetName: string;
    releaseVersion: string;
    sourceUrl: string;
    sourceRole: string;
    checksum: string;
    importedRowCount: number;
    canonicalMatches: number;
    createdRecords: number;
    updatedRecords: number;
    rejectedRecords: number;
    unresolvedRecords: number;
    status: string;
    summary: Record<string, unknown>;
  },
) {
  await sql`
    insert into college_universe_coverage_manifests (
      provider, dataset_name, release_version, source_url, source_role, checksum,
      imported_row_count, canonical_matches, created_records, updated_records,
      rejected_records, unresolved_records, started_at, finished_at, importer_version,
      status, summary_json
    ) values (
      ${input.provider}, ${input.datasetName}, ${input.releaseVersion}, ${input.sourceUrl},
      ${input.sourceRole}, ${input.checksum}, ${input.importedRowCount}, ${input.canonicalMatches},
      ${input.createdRecords}, ${input.updatedRecords}, ${input.rejectedRecords},
      ${input.unresolvedRecords}, now(), now(), ${COLLEGE_UNIVERSE_IMPORTER_VERSION},
      ${input.status}, ${sql.json(input.summary as never)}
    )
    on conflict (provider, dataset_name, release_version) do update set
      checksum = excluded.checksum,
      imported_row_count = excluded.imported_row_count,
      canonical_matches = excluded.canonical_matches,
      created_records = excluded.created_records,
      updated_records = excluded.updated_records,
      rejected_records = excluded.rejected_records,
      unresolved_records = excluded.unresolved_records,
      finished_at = excluded.finished_at,
      status = excluded.status,
      summary_json = excluded.summary_json,
      updated_at = now()
  `;
}

const P3_QA_CATALOG_HOST = "ep-rapid-moon-b8fiiy1m.c-14.us-east-1.aws.neon.tech";
const P3_QA_CATALOG_DATABASE = "athlete_houze_p3_qa";

/**
 * Writes are allowed only for the isolated QA database. Production, the
 * pooler, and any other Neon branch are refused before a connection opens.
 */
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
    parsed.hostname !== P3_QA_CATALOG_HOST ||
    database !== P3_QA_CATALOG_DATABASE ||
    process.env.P3_QA_DATABASE_ASSERTION?.trim() !== "confirmed_p3_qa_nonproduction" ||
    process.env.P3_QA_PROJECT_ID?.trim() !== "empty-mountain-92760238" ||
    process.env.P3_QA_BRANCH_ID?.trim() !== "br-jolly-king-b85xxdhs";
  if (refused) {
    throw new Error(
      `REFUSE: college catalog import is not the isolated QA database (${parsed.hostname.split(".")[0]}/${database || "none"})`,
    );
  }
}

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing");
  const guarded = process.argv.includes("--p3-qa");
  if (guarded) assertP3QaCatalogTarget(url);
  if (process.argv.includes("--report-only")) {
    const { createDrizzleCollegeUniverseStore } = await import(
      "../src/lib/college-universe/store-drizzle"
    );
    const report = await buildCollegeCoverageReport(createDrizzleCollegeUniverseStore());
    console.log(JSON.stringify(report));
    return;
  }
  if (guarded) assertP3QaCatalogTarget(url);
  const sql = postgres(url, { max: 2, ssl: "require", connect_timeout: 30 });
  const now = new Date();
  const preserved = guarded
    ? await sql<{ users: number; athletes: number; journal: number }[]>`
        select
          (select count(*)::int from users) as users,
          (select count(*)::int from athletes) as athletes,
          (select count(*)::int from drizzle.__drizzle_migrations) as journal
      `
    : null;
  if (preserved?.[0]) {
    console.log(JSON.stringify({ preservedBefore: preserved[0] }));
  }
  try {
    const scorecardCsv = path.join(DOWNLOAD, "Most-Recent-Cohorts-Institution.csv");
    const scorecardZip = path.join(DOWNLOAD, "Most-Recent-Cohorts-Institution_06102026.zip");
    let batch: InstitutionDraft[] = [];
    let created = 0;
    let updated = 0;
    let valid = 0;
    let rejected = 0;
    const states: Record<string, number> = {};
    for await (const event of iterateScorecardCsvFile(scorecardCsv)) {
      if (event.kind !== "row") continue;
      if (event.row.rejected) {
        rejected += 1;
        continue;
      }
      valid += 1;
      const state = event.row.draft.state ?? "unknown";
      states[state] = (states[state] ?? 0) + 1;
      batch.push(event.row.draft);
      if (batch.length >= 200) {
        const counts = await upsertBatch(sql, batch, now);
        created += counts.created;
        updated += counts.updated;
        console.log(JSON.stringify({ scorecardProgress: { valid, created, updated } }));
        batch = [];
      }
    }
    if (batch.length) {
      const counts = await upsertBatch(sql, batch, now);
      created += counts.created;
      updated += counts.updated;
    }
    await writeManifest(sql, {
      provider: "college_scorecard",
      datasetName: "Most-Recent-Cohorts-Institution",
      releaseVersion: SCORECARD_RELEASE_DATE,
      sourceUrl: SCORECARD_BULK_URL,
      sourceRole: "official_bulk",
      checksum: sha256File(scorecardZip),
      importedRowCount: valid + rejected,
      canonicalMatches: valid,
      createdRecords: created,
      updatedRecords: updated,
      rejectedRecords: rejected,
      unresolvedRecords: 0,
      status: "completed",
      summary: { states, valid, rejected },
    });
    console.log(JSON.stringify({ scorecardDone: { valid, rejected, created, updated } }));

    const ipedsCsv = path.join(DOWNLOAD, "HD2024.csv");
    const ipedsZip = path.join(DOWNLOAD, "HD2024.zip");
    const ipeds = analyzeIpedsHdCsv(readFileSync(ipedsCsv, "utf8"));
    created = 0;
    updated = 0;
    const ipedsDrafts = ipeds.mapped.filter((row) => !row.rejected).map((row) => row.draft);
    for (let i = 0; i < ipedsDrafts.length; i += 200) {
      const counts = await upsertBatch(sql, ipedsDrafts.slice(i, i + 200), now);
      created += counts.created;
      updated += counts.updated;
    }
    const aliasRows: Array<{ unitid: string; alias: string; normalized: string }> = [];
    for (const row of ipeds.mapped.filter((item) => !item.rejected)) {
      for (const alias of row.aliases) {
        aliasRows.push({
          unitid: row.unitid,
          alias,
          normalized: normalizeInstitutionName(alias),
        });
      }
    }
    for (let i = 0; i < aliasRows.length; i += 300) {
      const chunk = aliasRows.slice(i, i + 300);
      await sql`
        insert into college_universe_aliases (institution_id, alias, normalized_alias, alias_kind, reviewed)
        select i.id, v.alias, v.normalized, 'former_or_common', true
        from (values ${sql(chunk.map((row) => [row.unitid, row.alias, row.normalized]))}) as v(unitid, alias, normalized)
        join college_universe_institutions i on i.ipeds_unitid = v.unitid
        on conflict (institution_id, normalized_alias) do nothing
      `;
    }
    await writeManifest(sql, {
      provider: "ipeds",
      datasetName: "HD-directory",
      releaseVersion: "HD2024",
      sourceUrl: "https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip",
      sourceRole: "official_directory",
      checksum: sha256File(ipedsZip),
      importedRowCount: ipeds.totalSourceRows,
      canonicalMatches: ipeds.validRows,
      createdRecords: created,
      updatedRecords: updated,
      rejectedRecords: ipeds.rejectedRows,
      unresolvedRecords: 0,
      status: "completed",
      summary: { discoveredYear: 2024 },
    });
    console.log(JSON.stringify({ ipedsDone: { rows: ipeds.validRows, created, updated } }));

    const shared = readFileSync(path.join(DOWNLOAD, "eada-xlsx/xl/sharedStrings.xml"), "utf8");
    const sheet = readFileSync(path.join(DOWNLOAD, "eada-xlsx/xl/worksheets/sheet1.xml"), "utf8");
    const eadaRows = parseEadaInstitutionSheet(shared, sheet);
    const football = eadaRows.filter((row) => row.footballSponsorship === "yes");
    let programsCreated = 0;
    for (const row of football) {
      const draft = eadaFootballProgramDraft(row);
      const publicKey = institutionPublicKey({
        officialName: row.officialName,
        ipedsUnitid: row.unitid,
        state: row.state,
      });
      const inst = await sql<{ id: string; public_key: string }[]>`
        select id, public_key from college_universe_institutions
        where ipeds_unitid = ${row.unitid} or public_key = ${publicKey}
        limit 1
      `;
      if (!inst[0]) continue;
      const progKey = programPublicKey(inst[0].public_key, draft);
      if (!draft.governingBody) continue;
      const programName = row.officialName.trim();
      const inserted = await sql`
        insert into college_universe_athletic_programs (
          public_key, institution_id, program_name, normalized_program_name, source_provider,
          sport, gender_category, designation, governing_body,
          division, subdivision, program_status, verification_status, is_published, last_verified_at
        ) values (
          ${progKey}, ${inst[0].id}, ${programName}, ${normalizeInstitutionName(programName)}, 'eada',
          'football', 'men', 'varsity', ${draft.governingBody},
          ${draft.division ?? null}, ${draft.subdivision ?? null}, 'active', 'verified', true, ${now}
        )
        on conflict (public_key) do update set
          program_name = excluded.program_name,
          normalized_program_name = excluded.normalized_program_name,
          governing_body = excluded.governing_body,
          division = coalesce(college_universe_athletic_programs.division, excluded.division),
          last_verified_at = excluded.last_verified_at,
          updated_at = ${now}
        returning (xmax = 0) as created
      `;
      if (inserted[0]?.created) programsCreated += 1;
    }
    await writeManifest(sql, {
      provider: "eada",
      datasetName: "EADA_instLevel",
      releaseVersion: "2025",
      sourceUrl: EADA_FILE_DOWNLOAD_API("EADA_2024-2025.zip"),
      sourceRole: "official_bulk",
      checksum: sha256File(path.join(DOWNLOAD, "EADA_2024-2025.zip")),
      importedRowCount: eadaRows.length,
      canonicalMatches: football.length,
      createdRecords: programsCreated,
      updatedRecords: 0,
      rejectedRecords: 0,
      unresolvedRecords: 0,
      status: "completed",
      summary: {
        eadaInstitutions: eadaRows.length,
        footballYes: football.length,
        notAuthoritativeForDivision: true,
      },
    });
    console.log(JSON.stringify({ eadaDone: { institutions: eadaRows.length, football: football.length, programsCreated } }));
    if (preserved?.[0]) {
      const after = await sql<{ users: number; athletes: number; journal: number }[]>`
        select
          (select count(*)::int from users) as users,
          (select count(*)::int from athletes) as athletes,
          (select count(*)::int from drizzle.__drizzle_migrations) as journal
      `;
      const same =
        after[0]?.users === preserved[0].users &&
        after[0]?.athletes === preserved[0].athletes &&
        after[0]?.journal === preserved[0].journal;
      console.log(JSON.stringify({ preservedAfter: after[0], preserved: same }));
      if (!same) throw new Error("REFUSE: catalog import changed QA users, athletes, or migration history");
    }
  } finally {
    await sql.end({ timeout: 5 });
  }

  const { createDrizzleCollegeUniverseStore } = await import(
    "../src/lib/college-universe/store-drizzle"
  );
  const store = createDrizzleCollegeUniverseStore();
  await recordBlockedAssociationSources(store, [
    {
      provider: "ncaa",
      sourceUrl: NCAA_MEMBERSHIP_PAGE,
      reason: `NCAA membership directory HTML is public and unparsed. Sponsorship workbook: ${NCAA_SPONSORSHIP_PAGE}`,
    },
    {
      provider: "naia",
      sourceUrl: NAIA_INSTITUTIONS_PDF,
      reason: "NAIA published a public PDF directory; membership rows were not parsed.",
    },
    {
      provider: "njcaa",
      sourceUrl: NJCAA_MEMBERS_PAGE,
      reason: "NJCAA member directory is a public JavaScript shell; member rows were not parsed.",
    },
    {
      provider: "cccaa",
      sourceUrl: CCCAA_PAGE,
      reason: "3C2A/CCCAA publishes a public PDF directory; membership rows were not parsed.",
    },
  ]);
  const legacy = await reconcileLegacyFootballPrograms(store);
  console.log(JSON.stringify({ legacyReconcile: legacy }));
  const report = await buildCollegeCoverageReport(store);
  console.log(
    JSON.stringify({
      canonicalInstitutionTotal: report.canonicalInstitutionTotal,
      institutionsByStateCount: Object.keys(report.institutionsByState).length,
      footballProgramsByGoverningBody: report.footballProgramsByGoverningBody,
      normalizedFootballPrograms: report.normalizedFootballPrograms,
      transitionalLegacyProgramsRetained: report.transitionalLegacyProgramsRetained,
      unresolvedExceptions: report.unresolvedExceptions,
      institutionUniverseReady: report.institutionUniverseReady,
      footballUniverseReady: report.footballUniverseReady,
      readinessBlockers: report.readinessBlockers,
    }),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message.slice(0, 500) : error);
  process.exit(1);
});
