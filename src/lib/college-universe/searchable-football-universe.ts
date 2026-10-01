import type {
  CollegeUniverseProvider,
  GoverningBody,
  ProgramSourceEvidenceClass,
  ProgramStatus,
} from "./types";
import { COLLEGE_UNIVERSE_IMPORTER_VERSION } from "./types";
import { buildIdentityIndex, resolveInstitutionIdentity } from "./identity";
import type { CollegeUniverseStore } from "./store.types";
import { evidenceClassForFootballProvider } from "./source-evidence";

export const SEARCHABLE_FOOTBALL_UNIVERSE_SCHEMA_VERSION = 1;

export type SearchableFootballProgramRow = {
  programName: string;
  sourceProvider: CollegeUniverseProvider;
  sourceProgramKey: string;
  ipedsUnitid: string;
  state: string | null;
  governingBody: GoverningBody;
  division: string | null;
  subdivision: string | null;
  conference: string | null;
  programStatus: ProgramStatus;
  verificationStatus: "verified" | "source_reported" | "unverified" | "stale";
  lastVerifiedAt: string;
};

export type SearchableFootballUniverseSnapshot = {
  schemaVersion: number;
  releaseVersion: string;
  generatedAt: string;
  sources: Array<{
    provider: CollegeUniverseProvider;
    url: string;
    sha256?: string;
    season: string;
    rows: number;
  }>;
  programs: SearchableFootballProgramRow[];
};

function isString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function parseSearchableFootballUniverse(
  value: unknown,
):
  | { ok: true; snapshot: SearchableFootballUniverseSnapshot }
  | { ok: false; error: string } {
  if (!value || typeof value !== "object") {
    return { ok: false, error: "football universe snapshot must be an object" };
  }
  const input = value as Partial<SearchableFootballUniverseSnapshot>;
  if (input.schemaVersion !== SEARCHABLE_FOOTBALL_UNIVERSE_SCHEMA_VERSION) {
    return { ok: false, error: "unsupported football universe schema version" };
  }
  if (!isString(input.releaseVersion) || !isString(input.generatedAt)) {
    return { ok: false, error: "snapshot release metadata is missing" };
  }
  if (!Array.isArray(input.sources) || !Array.isArray(input.programs)) {
    return { ok: false, error: "snapshot sources or programs are missing" };
  }
  const providers = new Set([
    "ipeds",
    "college_scorecard",
    "eada",
    "dapip",
    "federal_student_aid",
    "ncaa",
    "naia",
    "njcaa",
    "cccaa",
    "reviewed_official_sample",
    "legacy_public_registry",
  ]);
  const bodies = new Set(["ncaa", "naia", "njcaa", "cccaa", "unknown"]);
  const statuses = new Set([
    "active",
    "inactive",
    "returning",
    "provisional",
    "reclassifying",
    "hiatus",
    "discontinued",
  ]);
  const sourceByProvider = new Map(
    input.sources.map((source) => [source.provider, source] as const),
  );
  const seen = new Set<string>();
  for (const row of input.programs) {
    if (
      !row ||
      !isString(row.programName) ||
      !isString(row.sourceProgramKey) ||
      !isString(row.ipedsUnitid) ||
      !isString(row.lastVerifiedAt) ||
      !providers.has(row.sourceProvider) ||
      !sourceByProvider.has(row.sourceProvider) ||
      !bodies.has(row.governingBody) ||
      !statuses.has(row.programStatus)
    ) {
      return { ok: false, error: "snapshot contains an invalid football program row" };
    }
    const identity = `${row.sourceProvider}|${row.sourceProgramKey}`;
    if (seen.has(identity)) {
      return { ok: false, error: `duplicate football source identity: ${identity}` };
    }
    seen.add(identity);
  }
  return { ok: true, snapshot: input as SearchableFootballUniverseSnapshot };
}

export type SearchableFootballImportResult = {
  releaseVersion: string;
  sourceRecordsImported: number;
  distinctCanonicalPrograms: number;
  programsWithMultipleSources: number;
  searchablePrograms: number;
  unresolvedSourceRecords: number;
  missingSourceIdentities: number;
  mappingsCreated: number;
  mappingsUnchanged: number;
  created: number;
  updated: number;
  imported: number;
  mapped: number;
  unresolved: number;
};

function evidenceClassFor(provider: CollegeUniverseProvider): ProgramSourceEvidenceClass {
  return evidenceClassForFootballProvider(provider);
}

export async function ingestSearchableFootballUniverse(
  store: CollegeUniverseStore,
  payload: unknown,
  options?: { dryRun?: boolean },
): Promise<SearchableFootballImportResult> {
  const parsed = parseSearchableFootballUniverse(payload);
  if (!parsed.ok) throw new Error(parsed.error);
  const snapshot = parsed.snapshot;
  const dryRun = options?.dryRun ?? false;
  const [institutions, aliases] = await Promise.all([
    store.listInstitutions(),
    store.listAliases(),
  ]);
  const identityIndex = buildIdentityIndex(institutions, aliases);
  let mapped = 0;
  let created = 0;
  let updated = 0;
  let unresolved = 0;
  let mappingsCreated = 0;
  let mappingsUnchanged = 0;
  const touchedProgramIds = new Set<string>();
  const byProvider = new Map<
    CollegeUniverseProvider,
    { mapped: number; created: number; updated: number; unresolved: number }
  >();
  const providerCounts = (provider: CollegeUniverseProvider) => {
    const existing = byProvider.get(provider);
    if (existing) return existing;
    const next = { mapped: 0, created: 0, updated: 0, unresolved: 0 };
    byProvider.set(provider, next);
    return next;
  };

  for (const row of snapshot.programs) {
    const counts = providerCounts(row.sourceProvider);
    const source = snapshot.sources.find((item) => item.provider === row.sourceProvider);
    if (!source) throw new Error(`snapshot source metadata missing: ${row.sourceProvider}`);
    const existingMapping = dryRun
      ? null
      : await store.getProgramSourceByIdentity(row.sourceProvider, row.sourceProgramKey);
    if (existingMapping) {
      mapped += 1;
      counts.mapped += 1;
      mappingsUnchanged += 1;
      touchedProgramIds.add(existingMapping.athleticProgramId);
      if (!dryRun) {
        const program = await store.getProgramById(existingMapping.athleticProgramId);
        if (program) {
          await store.upsertProgram({
            institutionId: program.institutionId,
            programName: program.programName ?? row.programName,
            sourceProvider: row.sourceProvider,
            sourceProgramKey: row.sourceProgramKey,
            sport: "football",
            genderCategory: program.genderCategory,
            designation: program.designation,
            governingBody: row.governingBody,
            division: row.division,
            subdivision: row.subdivision,
            conference: row.conference,
            programStatus: row.programStatus,
            verificationStatus: row.verificationStatus,
            lastVerifiedAt: row.lastVerifiedAt,
            isPublished: true,
          });
          await store.upsertProgramSource({
            athleticProgramId: existingMapping.athleticProgramId,
            sourceProvider: row.sourceProvider,
            sourceProgramKey: row.sourceProgramKey,
            sourceUrl: source.url,
            datasetVersion: snapshot.releaseVersion,
            applicableSeason: source.season,
            retrievedAt: snapshot.generatedAt,
            verifiedAt: row.lastVerifiedAt,
            evidenceClass: evidenceClassFor(row.sourceProvider),
            confidence: row.verificationStatus === "verified" ? "high" : "medium",
            sourceStatus: "active",
            metadata: {
              releaseVersion: snapshot.releaseVersion,
              ipedsUnitid: row.ipedsUnitid,
            },
          });
        }
      }
      continue;
    }

    const match = resolveInstitutionIdentity(
      {
        programName: row.programName,
        officialName: row.programName,
        ipedsUnitid: row.ipedsUnitid,
        state: row.state,
        sport: "football",
        governingBody: row.governingBody,
      },
      identityIndex,
    );
    if (match.kind === "none") {
      unresolved += 1;
      counts.unresolved += 1;
      if (!dryRun) {
        await store.insertException({
          exceptionKind: "unmatched_athletics_program",
          title: row.programName,
          detail:
            "Versioned official-source football row could not be attached to a canonical institution and remains searchable only after operator reconciliation.",
          provider: row.sourceProvider,
          sourceUrl: source.url,
          payload: {
            releaseVersion: snapshot.releaseVersion,
            sourceProgramKey: row.sourceProgramKey,
            ipedsUnitid: row.ipedsUnitid,
          },
        });
      }
      continue;
    }
    mapped += 1;
    counts.mapped += 1;
    if (dryRun) continue;

    const result = await store.upsertProgram({
      institutionId: match.institution.id,
      programName: row.programName,
      sourceProvider: row.sourceProvider,
      sourceProgramKey: row.sourceProgramKey,
      ipedsUnitid: row.ipedsUnitid,
      state: row.state,
      sport: "football",
      genderCategory: "men",
      designation: "varsity",
      governingBody: row.governingBody,
      division: row.division,
      subdivision: row.subdivision,
      conference: row.conference,
      programStatus: row.programStatus,
      verificationStatus: row.verificationStatus,
      lastVerifiedAt: row.lastVerifiedAt,
      isPublished: true,
    });
    if (result.created) {
      created += 1;
      counts.created += 1;
    } else {
      updated += 1;
      counts.updated += 1;
    }
    touchedProgramIds.add(result.record.id);
    const mapping = await store.upsertProgramSource({
      athleticProgramId: result.record.id,
      sourceProvider: row.sourceProvider,
      sourceProgramKey: row.sourceProgramKey,
      sourceUrl: source.url,
      datasetVersion: snapshot.releaseVersion,
      applicableSeason: source.season,
      retrievedAt: snapshot.generatedAt,
      verifiedAt: row.lastVerifiedAt,
      evidenceClass: evidenceClassFor(row.sourceProvider),
      confidence: row.verificationStatus === "verified" ? "high" : "medium",
      sourceStatus: "active",
      metadata: {
        releaseVersion: snapshot.releaseVersion,
        ipedsUnitid: row.ipedsUnitid,
      },
    });
    if (mapping.created) mappingsCreated += 1;
    else mappingsUnchanged += 1;
    await store.insertFact({
      institutionId: match.institution.id,
      programId: result.record.id,
      provider: row.sourceProvider,
      sourceUrl: source.url,
      sourceTitle: `${row.programName} football sponsorship`,
      retrievedAt: snapshot.generatedAt,
      applicableDataYear: source.season,
      applicableSeason: source.season,
      effectiveDate: row.lastVerifiedAt,
      confidence: row.verificationStatus === "verified" ? "high" : "medium",
      reviewStatus: row.verificationStatus,
      staleAt: null,
      ingestionJobId: null,
      factKind: "football_sponsorship",
      factKey: row.sourceProgramKey,
      factValue: {
        programName: row.programName,
        governingBody: row.governingBody,
        division: row.division,
        subdivision: row.subdivision,
        conference: row.conference,
        programStatus: row.programStatus,
      },
      correctionOfFactId: null,
      idempotencyKey:
        `football-universe:${snapshot.releaseVersion}:${row.sourceProvider}:${row.sourceProgramKey}`,
    });
  }

  if (!dryRun) {
    for (const source of snapshot.sources) {
      const rows = snapshot.programs.filter((row) => row.sourceProvider === source.provider);
      const counts = providerCounts(source.provider);
      await store.upsertCoverageManifest({
        provider: source.provider,
        datasetName:
          source.provider === "ncaa"
            ? "projected-sports-sponsorship-by-school"
            : source.provider === "eada"
              ? "EADA_schools_football"
              : "reviewed-football-correction",
        releaseVersion: source.season,
        sourceUrl: source.url,
        sourceRole:
          source.provider === "reviewed_official_sample"
            ? "official_institution"
            : "official_bulk",
        checksum: source.sha256 ?? null,
        importedRowCount: rows.length,
        canonicalMatches: counts.mapped,
        createdRecords: counts.created,
        updatedRecords: counts.updated,
        unresolvedRecords: counts.unresolved,
        rejectedRecords: 0,
        startedAt: snapshot.generatedAt,
        finishedAt: new Date().toISOString(),
        importerVersion: COLLEGE_UNIVERSE_IMPORTER_VERSION,
        status: "completed",
        summary: {
          searchableCoverage: true,
          associationAuthority: source.provider === "ncaa",
          sourceDeclaredRows: source.rows,
          releaseVersion: snapshot.releaseVersion,
          sourceRecordsAreNotDistinctPrograms: true,
        },
      });
    }
  }

  const storedMappings = dryRun ? [] : await store.listProgramSources();
  const required = snapshot.programs.map(
    (row) => `${row.sourceProvider}|${row.sourceProgramKey}`,
  );
  const storedKeys = new Set(
    storedMappings.map((row) => `${row.sourceProvider}|${row.sourceProgramKey}`),
  );
  const missingSourceIdentities = dryRun
    ? 0
    : required.filter((key) => !storedKeys.has(key)).length;
  const mappingsByProgram = new Map<string, number>();
  for (const mapping of storedMappings) {
    mappingsByProgram.set(
      mapping.athleticProgramId,
      (mappingsByProgram.get(mapping.athleticProgramId) ?? 0) + 1,
    );
  }

  return {
    releaseVersion: snapshot.releaseVersion,
    sourceRecordsImported: snapshot.programs.length,
    distinctCanonicalPrograms: touchedProgramIds.size,
    programsWithMultipleSources: [...mappingsByProgram.values()].filter((count) => count > 1).length,
    searchablePrograms: touchedProgramIds.size || mapped,
    unresolvedSourceRecords: unresolved,
    missingSourceIdentities,
    mappingsCreated,
    mappingsUnchanged,
    created,
    updated,
    imported: snapshot.programs.length,
    mapped,
    unresolved,
  };
}
