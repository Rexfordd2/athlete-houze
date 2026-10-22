import { COLLEGE_UNIVERSE_IMPORTER_VERSION } from "./types";
import type { CollegeUniverseStore } from "./store.types";
import type { InstitutionDraft, SourceRole } from "./types";
import {
  analyzeScorecardCsv,
  iterateScorecardCsvFile,
  type ScorecardBulkStats,
} from "./scorecard-bulk";
import { analyzeIpedsHdCsv } from "./ipeds-directory";
import { eadaFootballProgramDraft, parseEadaInstitutionSheet } from "./eada";
import { ingestAthleticProgramPages, staticPageFetcher } from "./ingest";

export type BulkIngestResult = {
  stats: ScorecardBulkStats | Record<string, unknown>;
  created: number;
  updated: number;
  rejected: number;
  exceptions: number;
};

async function ingestDrafts(
  store: CollegeUniverseStore,
  drafts: InstitutionDraft[],
  rejected: Array<{ name: string; reason: string; provider: string }>,
  options: { dryRun: boolean; provider: string; now: string },
): Promise<{ created: number; updated: number; rejected: number; exceptions: number }> {
  let created = 0;
  let updated = 0;
  let exceptions = 0;
  if (!options.dryRun) {
    for (const draft of drafts) {
      const result = await store.upsertInstitution({
        ...draft,
        lastVerifiedAt: draft.lastVerifiedAt ?? options.now,
      });
      if (result.created) created += 1;
      else updated += 1;
      for (const alias of draft.aliases ?? []) {
        await store.addAlias({
          institutionId: result.record.id,
          alias: alias.alias,
          aliasKind: alias.aliasKind,
          reviewed: alias.reviewed,
        });
      }
      for (const campus of draft.campuses ?? []) {
        await store.upsertCampus({ institutionId: result.record.id, ...campus });
      }
    }
    for (const row of rejected) {
      await store.insertException({
        exceptionKind: "source_row_rejected",
        title: row.name,
        detail: row.reason,
        provider: row.provider,
        payload: { reason: row.reason },
      });
      exceptions += 1;
    }
  }
  return { created, updated, rejected: rejected.length, exceptions };
}

export async function ingestScorecardBulkText(
  store: CollegeUniverseStore,
  csvText: string,
  options: {
    dryRun?: boolean;
    sourceUrl: string;
    releaseVersion: string;
    checksum: string;
    now?: string;
  },
): Promise<BulkIngestResult> {
  const analyzed = analyzeScorecardCsv(csvText);
  if (!analyzed.headers.ok) {
    throw new Error(
      `Scorecard headers missing required columns: ${analyzed.headers.missingRequired.join(",")}`,
    );
  }
  const valid = analyzed.mapped.filter((row) => !row.rejected).map((row) => row.draft);
  const rejected = analyzed.mapped
    .filter((row) => row.rejected)
    .map((row) => ({
      name: row.draft.officialName,
      reason: row.rejectReason ?? "rejected",
      provider: "college_scorecard",
    }));
  const now = options.now ?? new Date().toISOString();
  const counts = await ingestDrafts(store, valid, rejected, {
    dryRun: options.dryRun ?? false,
    provider: "college_scorecard",
    now,
  });
  if (!options.dryRun) {
    await store.upsertCoverageManifest({
      provider: "college_scorecard",
      datasetName: "Most-Recent-Cohorts-Institution",
      releaseVersion: options.releaseVersion,
      sourceUrl: options.sourceUrl,
      sourceRole: "official_bulk" satisfies SourceRole,
      checksum: options.checksum,
      importedRowCount: analyzed.stats.totalSourceRows,
      canonicalMatches: analyzed.stats.validRows,
      createdRecords: counts.created,
      updatedRecords: counts.updated,
      rejectedRecords: counts.rejected,
      unresolvedRecords: 0,
      startedAt: now,
      finishedAt: new Date().toISOString(),
      importerVersion: COLLEGE_UNIVERSE_IMPORTER_VERSION,
      status: "completed",
      summary: { ...analyzed.stats, headerColumnCount: analyzed.headers.columnCount },
    });
  }
  return { stats: analyzed.stats, ...counts };
}

export async function ingestScorecardBulkFile(
  store: CollegeUniverseStore,
  filePath: string,
  options: {
    dryRun?: boolean;
    sourceUrl: string;
    releaseVersion: string;
    checksum: string;
    now?: string;
    batchSize?: number;
  },
): Promise<BulkIngestResult> {
  const now = options.now ?? new Date().toISOString();
  const batchSize = options.batchSize ?? 100;
  const stats: ScorecardBulkStats = {
    totalSourceRows: 0,
    validRows: 0,
    rejectedRows: 0,
    duplicateUnitids: 0,
    duplicateOpeids: 0,
    missingIdentifiers: 0,
    closedInstitutions: 0,
    operatingInstitutions: 0,
    states: {},
    malformedRows: 0,
    rejectedReasons: {},
  };
  const seenUnitid = new Map<string, number>();
  const seenOpeid = new Map<string, number>();
  let created = 0;
  let updated = 0;
  let exceptions = 0;
  let batch: InstitutionDraft[] = [];
  let headerOk = false;

  async function flush(): Promise<void> {
    if (options.dryRun || batch.length === 0) {
      batch = [];
      return;
    }
    const counts = await ingestDrafts(store, batch, [], {
      dryRun: false,
      provider: "college_scorecard",
      now,
    });
    created += counts.created;
    updated += counts.updated;
    batch = [];
  }

  for await (const event of iterateScorecardCsvFile(filePath)) {
    if (event.kind === "headers") {
      if (!event.validation.ok) {
        throw new Error(
          `Scorecard headers missing required columns: ${event.validation.missingRequired.join(",")}`,
        );
      }
      headerOk = true;
      continue;
    }
    if (event.kind === "malformed") {
      stats.totalSourceRows += 1;
      stats.rejectedRows += 1;
      stats.malformedRows += 1;
      stats.rejectedReasons.column_count_mismatch =
        (stats.rejectedReasons.column_count_mismatch ?? 0) + 1;
      if (!options.dryRun) {
        await store.insertException({
          exceptionKind: "source_row_rejected",
          title: "Malformed Scorecard row",
          detail: event.reason,
          provider: "college_scorecard",
          payload: { raw: event.raw },
        });
        exceptions += 1;
      }
      continue;
    }
    const row = event.row;
    stats.totalSourceRows += 1;
    if (row.rejected) {
      stats.rejectedRows += 1;
      stats.missingIdentifiers += 1;
      const reason = row.rejectReason ?? "rejected";
      stats.rejectedReasons[reason] = (stats.rejectedReasons[reason] ?? 0) + 1;
      if (!options.dryRun) {
        await store.insertException({
          exceptionKind: "source_row_rejected",
          title: row.draft.officialName,
          detail: reason,
          provider: "college_scorecard",
        });
        exceptions += 1;
      }
      continue;
    }
    stats.validRows += 1;
    if (row.draft.institutionStatus === "closed") stats.closedInstitutions += 1;
    else stats.operatingInstitutions += 1;
    const state = row.draft.state ?? "unknown";
    stats.states[state] = (stats.states[state] ?? 0) + 1;
    seenUnitid.set(row.unitid, (seenUnitid.get(row.unitid) ?? 0) + 1);
    if (row.opeid) seenOpeid.set(row.opeid, (seenOpeid.get(row.opeid) ?? 0) + 1);
    batch.push(row.draft);
    if (batch.length >= batchSize) await flush();
  }
  await flush();
  stats.duplicateUnitids = [...seenUnitid.values()].filter((count) => count > 1).length;
  stats.duplicateOpeids = [...seenOpeid.values()].filter((count) => count > 1).length;
  if (!headerOk) throw new Error("Scorecard CSV had no header row");
  if (!options.dryRun) {
    await store.upsertCoverageManifest({
      provider: "college_scorecard",
      datasetName: "Most-Recent-Cohorts-Institution",
      releaseVersion: options.releaseVersion,
      sourceUrl: options.sourceUrl,
      sourceRole: "official_bulk",
      checksum: options.checksum,
      importedRowCount: stats.totalSourceRows,
      canonicalMatches: stats.validRows,
      createdRecords: created,
      updatedRecords: updated,
      rejectedRecords: stats.rejectedRows,
      unresolvedRecords: 0,
      startedAt: now,
      finishedAt: new Date().toISOString(),
      importerVersion: COLLEGE_UNIVERSE_IMPORTER_VERSION,
      status: "completed",
      summary: { ...stats },
    });
  }
  return { stats, created, updated, rejected: stats.rejectedRows, exceptions };
}

export async function ingestIpedsHdText(
  store: CollegeUniverseStore,
  csvText: string,
  options: {
    dryRun?: boolean;
    sourceUrl: string;
    releaseVersion: string;
    checksum: string;
    now?: string;
  },
): Promise<BulkIngestResult> {
  const analyzed = analyzeIpedsHdCsv(csvText);
  if (!analyzed.headers.ok) {
    throw new Error(`IPEDS HD headers missing: ${analyzed.headers.missingRequired.join(",")}`);
  }
  const valid = analyzed.mapped.filter((row) => !row.rejected).map((row) => row.draft);
  const rejected = analyzed.mapped
    .filter((row) => row.rejected)
    .map((row) => ({
      name: row.draft.officialName,
      reason: row.rejectReason ?? "rejected",
      provider: "ipeds",
    }));
  const now = options.now ?? new Date().toISOString();
  const counts = await ingestDrafts(store, valid, rejected, {
    dryRun: options.dryRun ?? false,
    provider: "ipeds",
    now,
  });
  if (!options.dryRun) {
    await store.upsertCoverageManifest({
      provider: "ipeds",
      datasetName: "HD-directory",
      releaseVersion: options.releaseVersion,
      sourceUrl: options.sourceUrl,
      sourceRole: "official_directory",
      checksum: options.checksum,
      importedRowCount: analyzed.totalSourceRows,
      canonicalMatches: analyzed.validRows,
      createdRecords: counts.created,
      updatedRecords: counts.updated,
      rejectedRecords: counts.rejected,
      unresolvedRecords: 0,
      startedAt: now,
      finishedAt: new Date().toISOString(),
      importerVersion: COLLEGE_UNIVERSE_IMPORTER_VERSION,
      status: "completed",
      summary: {
        totalSourceRows: analyzed.totalSourceRows,
        validRows: analyzed.validRows,
        rejectedRows: analyzed.rejectedRows,
      },
    });
  }
  return {
    stats: {
      totalSourceRows: analyzed.totalSourceRows,
      validRows: analyzed.validRows,
      rejectedRows: analyzed.rejectedRows,
    },
    ...counts,
  };
}

export async function ingestEadaSheet(
  store: CollegeUniverseStore,
  sharedXml: string,
  sheetXml: string,
  options: {
    dryRun?: boolean;
    sourceUrl: string;
    releaseVersion: string;
    checksum: string;
  },
) {
  const rows = parseEadaInstitutionSheet(sharedXml, sheetXml);
  const football = rows.filter((row) => row.footballSponsorship === "yes");
  const summary = options.dryRun
    ? { sourceRecordsSeen: football.length, programsCreated: 0, exceptionsCreated: 0 }
    : await ingestAthleticProgramPages({
        store,
        provider: "eada",
        sourceVersion: options.releaseVersion,
        sourceUrl: options.sourceUrl,
        sourceTitle: "EADA institution classification football sponsorship",
        fetchPage: staticPageFetcher(football.map(eadaFootballProgramDraft), 100),
      });
  if (!options.dryRun) {
    await store.upsertCoverageManifest({
      provider: "eada",
      datasetName: "EADA_instLevel",
      releaseVersion: options.releaseVersion,
      sourceUrl: options.sourceUrl,
      sourceRole: "official_bulk",
      checksum: options.checksum,
      importedRowCount: rows.length,
      canonicalMatches: football.length,
      createdRecords: summary.programsCreated,
      rejectedRecords: 0,
      unresolvedRecords: summary.exceptionsCreated,
      importerVersion: COLLEGE_UNIVERSE_IMPORTER_VERSION,
      status: "completed",
      summary: {
        eadaInstitutions: rows.length,
        footballYes: football.length,
        footballNo: rows.filter((row) => row.footballSponsorship === "no").length,
        footballUnknown: rows.filter((row) => row.footballSponsorship === "unknown").length,
        notAuthoritativeForDivision: true,
      },
    });
  }
  return { institutions: rows.length, football: football.length, summary };
}

export async function recordBlockedAssociationSources(
  store: CollegeUniverseStore,
  sources: Array<{ provider: string; sourceUrl: string; reason: string }>,
): Promise<void> {
  const existing = await store.listExceptions();
  for (const source of sources) {
    await store.upsertCoverageManifest({
      provider: source.provider,
      datasetName: `${source.provider}-directory`,
      releaseVersion: "public-unparsed",
      sourceUrl: source.sourceUrl,
      sourceRole: "official_directory",
      importerVersion: COLLEGE_UNIVERSE_IMPORTER_VERSION,
      status: "public_unparsed",
      unresolvedRecords: 1,
      summary: { reason: source.reason, accessBlocked: false, ingestion: "public_unparsed" },
    });
    const alreadyRecorded = existing.some(
      (row) =>
        row.exceptionKind === "governing_body_source_blocked" &&
        row.provider === source.provider,
    );
    if (alreadyRecorded) continue;
    await store.insertException({
      exceptionKind: "governing_body_source_blocked",
      title: `${source.provider} membership directory was not parsed`,
      detail: `${source.reason} Public access is available. Membership is not football sponsorship. This is not an access restriction.`,
      provider: source.provider,
      sourceUrl: source.sourceUrl,
    });
  }
}
