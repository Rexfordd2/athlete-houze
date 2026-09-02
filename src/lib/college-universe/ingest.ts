import {
  buildIdentityIndex,
  detectDuplicateExternalIds,
  institutionPublicKey,
  normalizeInstitutionName,
  resolveInstitutionIdentity,
} from "./identity";
import type { CollegeUniverseStore } from "./store.types";
import type {
  AthleticProgramDraft,
  CollegeInstitutionRecord,
  CollegeUniverseProvider,
  ImportSummary,
  InstitutionDraft,
  ProviderPage,
  ReconciliationExceptionKind,
} from "./types";
import {
  REVIEWED_OFFICIAL_SAMPLE_RETRIEVED_AT,
  REVIEWED_OFFICIAL_SAMPLE_SOURCES,
  REVIEWED_OFFICIAL_SAMPLE_VERSION,
  REVIEWED_SAMPLE_EXCEPTIONS,
  REVIEWED_SAMPLE_INSTITUTIONS,
  REVIEWED_SAMPLE_MEMBERSHIPS,
  REVIEWED_SAMPLE_NON_FOOTBALL_SPORTS,
  REVIEWED_SAMPLE_PROGRAMS,
} from "./fixtures/reviewed-official-sample";
import { PUBLIC_COLLEGE_CATALOG } from "@/lib/athlete-houze/public-college-catalog.generated";

export type PageFetcher<T> = (pageToken: string | null) => Promise<ProviderPage<T>>;

export type IngestOptions = {
  store: CollegeUniverseStore;
  provider: CollegeUniverseProvider;
  sourceVersion: string;
  sourceUrl: string;
  sourceTitle: string;
  dryRun?: boolean;
  resumeJobId?: string;
  failOnPageToken?: string | null;
  now?: string;
};

async function recordFact(
  store: CollegeUniverseStore,
  dryRun: boolean,
  input: Parameters<CollegeUniverseStore["insertFact"]>[0],
): Promise<boolean> {
  if (dryRun) return true;
  const existing = (await store.listFacts()).find(
    (fact) => fact.idempotencyKey === input.idempotencyKey,
  );
  if (existing?.reviewStatus === "reviewed_correction") {
    await store.insertException({
      exceptionKind: "provider_conflicts_reviewed_correction",
      title: "Provider refresh conflicts with a reviewed correction",
      detail: `${input.provider} ${input.factKey} would overwrite a newer reviewed correction.`,
      provider: input.provider,
      sourceUrl: input.sourceUrl,
      institutionId: input.institutionId,
      programId: input.programId,
      payload: { factKey: input.factKey },
      ingestionJobId: input.ingestionJobId,
    });
    return false;
  }
  const result = await store.insertFact(input);
  return result.created;
}

export async function ingestInstitutionPages(
  options: IngestOptions & { fetchPage: PageFetcher<InstitutionDraft> },
): Promise<ImportSummary> {
  const now = options.now ?? new Date().toISOString();
  const dryRun = options.dryRun ?? false;
  const job =
    options.resumeJobId && (await options.store.getJob(options.resumeJobId))
      ? (await options.store.getJob(options.resumeJobId))!
      : await options.store.createJob({
          provider: options.provider,
          sourceVersion: options.sourceVersion,
          dryRun,
        });
  await options.store.updateJob(job.id, {
    status: "running",
    startedAt: job.startedAt ?? now,
  });

  const summary: ImportSummary = {
    provider: options.provider,
    sourceVersion: options.sourceVersion,
    dryRun,
    pagesProcessed: 0,
    sourceRecordsSeen: 0,
    institutionsCreated: 0,
    institutionsUpdated: 0,
    programsCreated: 0,
    programsUpdated: 0,
    aliasesCreated: 0,
    exceptionsCreated: 0,
    factsCreated: 0,
    resumedFromPage: (job.cursor.pageToken as string | undefined) ?? null,
    failedAtPage: null,
  };

  let pageToken = (job.cursor.pageToken as string | undefined) ?? null;
  const seenTokens = new Set<string>();

  while (true) {
    const tokenKey = pageToken ?? "start";
    if (options.failOnPageToken && tokenKey === options.failOnPageToken) {
      summary.failedAtPage = tokenKey;
      await options.store.updateJob(job.id, {
        status: "failed",
        cursor: { pageToken: tokenKey },
        summary,
        finishedAt: now,
      });
      return summary;
    }

    const page = await options.fetchPage(pageToken);
    if (!dryRun) {
      await options.store.saveSnapshot({
        jobId: job.id,
        provider: options.provider,
        pageToken: tokenKey,
        payload: page.items,
      });
    }
    summary.pagesProcessed += 1;
    summary.sourceRecordsSeen += page.items.length;

    const institutions = await options.store.listInstitutions();
    const aliases = await options.store.listAliases();
    const index = buildIdentityIndex(institutions, aliases);

    for (const draft of page.items) {
      const match = resolveInstitutionIdentity(draft, index);
      if (match.kind === "none") {
        const dupes = institutions.filter(
          (row) =>
            row.normalizedName === normalizeInstitutionName(draft.officialName) &&
            row.state === (draft.state ?? null) &&
            row.city !== (draft.city ?? null),
        );
        if (dupes.length > 0) {
          if (!dryRun) {
            await options.store.insertException({
              exceptionKind: "duplicate_institution_candidate",
              title: draft.officialName,
              detail: "Same normalized name and state with a different city — not auto-merged.",
              provider: options.provider,
              payload: { publicKeys: dupes.map((row) => row.publicKey) },
              ingestionJobId: job.id,
            });
            summary.exceptionsCreated += 1;
          }
        }
      }

      if (dryRun) continue;

      const upserted = await options.store.upsertInstitution({
        ...draft,
        lastVerifiedAt: draft.lastVerifiedAt ?? now,
      });
      if (upserted.created) summary.institutionsCreated += 1;
      else summary.institutionsUpdated += 1;

      for (const alias of draft.aliases ?? []) {
        const added = await options.store.addAlias({
          institutionId: upserted.record.id,
          alias: alias.alias,
          aliasKind: alias.aliasKind,
          reviewed: alias.reviewed,
        });
        if (added.created) summary.aliasesCreated += 1;
      }
      for (const campus of draft.campuses ?? []) {
        await options.store.upsertCampus({
          institutionId: upserted.record.id,
          ...campus,
        });
      }
      const created = await recordFact(options.store, dryRun, {
        institutionId: upserted.record.id,
        programId: null,
        provider: options.provider,
        sourceUrl: options.sourceUrl,
        sourceTitle: options.sourceTitle,
        retrievedAt: now,
        applicableDataYear: options.sourceVersion,
        applicableSeason: null,
        effectiveDate: null,
        confidence: "medium",
        reviewStatus: "pending",
        staleAt: null,
        ingestionJobId: job.id,
        factKind: "identity",
        factKey: "official_name",
        factValue: draft.officialName,
        correctionOfFactId: null,
        idempotencyKey: `${options.provider}|${institutionPublicKey(draft)}|official_name|${options.sourceVersion}`,
      });
      if (created) summary.factsCreated += 1;
    }

    seenTokens.add(tokenKey);
    await options.store.updateJob(job.id, { cursor: { pageToken: page.nextPageToken } });
    if (!page.nextPageToken || seenTokens.has(page.nextPageToken)) break;
    pageToken = page.nextPageToken;
  }

  if (!dryRun) {
    const dups = detectDuplicateExternalIds(await options.store.listInstitutions());
    for (const dup of dups) {
      await options.store.insertException({
        exceptionKind: "duplicate_institution_candidate",
        title: `Duplicate ${dup.field} ${dup.value}`,
        detail: "Two canonical rows share an official external identifier.",
        provider: options.provider,
        payload: { publicKeys: dup.publicKeys },
        ingestionJobId: job.id,
      });
      summary.exceptionsCreated += 1;
    }
  }

  await options.store.updateJob(job.id, {
    status: dryRun ? "dry_run_complete" : "completed",
    summary,
    finishedAt: now,
  });
  return summary;
}

export async function ingestAthleticProgramPages(
  options: IngestOptions & { fetchPage: PageFetcher<AthleticProgramDraft> },
): Promise<ImportSummary> {
  const now = options.now ?? new Date().toISOString();
  const dryRun = options.dryRun ?? false;
  const job = await options.store.createJob({
    provider: options.provider,
    sourceVersion: options.sourceVersion,
    dryRun,
  });
  await options.store.updateJob(job.id, { status: "running", startedAt: now });

  const summary: ImportSummary = {
    provider: options.provider,
    sourceVersion: options.sourceVersion,
    dryRun,
    pagesProcessed: 0,
    sourceRecordsSeen: 0,
    institutionsCreated: 0,
    institutionsUpdated: 0,
    programsCreated: 0,
    programsUpdated: 0,
    aliasesCreated: 0,
    exceptionsCreated: 0,
    factsCreated: 0,
    resumedFromPage: null,
    failedAtPage: null,
  };

  let pageToken: string | null = null;
  while (true) {
    const page = await options.fetchPage(pageToken);
    summary.pagesProcessed += 1;
    summary.sourceRecordsSeen += page.items.length;
    const institutions = await options.store.listInstitutions();
    const aliases = await options.store.listAliases();
    const index = buildIdentityIndex(institutions, aliases);

    for (const draft of page.items) {
      const match = resolveInstitutionIdentity(draft, index);
      if (match.kind === "none") {
        if (!dryRun) {
          await options.store.insertException({
            exceptionKind: "unmatched_athletics_program",
            title: draft.officialName ?? "Unnamed athletic program",
            detail: "Athletics record could not be connected to a canonical institution.",
            provider: options.provider,
            sourceUrl: draft.officialAthleticsUrl,
            payload: { draft: draft as unknown as Record<string, unknown> },
            ingestionJobId: job.id,
          });
          summary.exceptionsCreated += 1;
          if (draft.programStatus === "provisional") {
            await options.store.insertException({
              exceptionKind: "provisional_membership",
              title: draft.officialName ?? "Provisional program",
              detail: "Provisional membership is visible to operators and was not discarded.",
              provider: options.provider,
              ingestionJobId: job.id,
            });
            summary.exceptionsCreated += 1;
          }
        }
        continue;
      }

      if (dryRun) continue;
      const institution = match.institution;
      const existingPrograms = await options.store.listPrograms({
        institutionId: institution.id,
        sport: draft.sport ?? "football",
      });
      const conflicting = existingPrograms.find(
        (row) =>
          row.governingBody !== draft.governingBody ||
          (row.division && draft.division && row.division !== draft.division),
      );
      if (conflicting && draft.governingBody !== conflicting.governingBody) {
        await options.store.insertException({
          exceptionKind: "conflicting_division",
          title: institution.officialName,
          detail: "Conflicting athletic memberships for the same institution/sport.",
          provider: options.provider,
          institutionId: institution.id,
          payload: {
            existingBody: conflicting.governingBody,
            incomingBody: draft.governingBody,
          },
          ingestionJobId: job.id,
        });
        summary.exceptionsCreated += 1;
      }

      const upserted = await options.store.upsertProgram({
        ...draft,
        institutionId: institution.id,
        lastVerifiedAt: draft.lastVerifiedAt ?? now,
      });
      if (upserted.created) summary.programsCreated += 1;
      else summary.programsUpdated += 1;

      await options.store.upsertMembership({
        institutionId: institution.id,
        governingBody: draft.governingBody,
        division: draft.division,
        subdivision: draft.subdivision,
        conference: draft.conference,
        membershipStatus:
          draft.programStatus === "provisional" ? "provisional" : "active",
        provisionalOrReclassifying:
          draft.programStatus === "provisional" ||
          draft.programStatus === "reclassifying",
        source: options.provider,
        lastVerifiedAt: draft.lastVerifiedAt ?? now,
      });

      if (draft.season) {
        await options.store.upsertSeason({
          programId: upserted.record.id,
          ...draft.season,
        });
      }
      if (draft.programStatus === "returning") {
        await options.store.insertException({
          exceptionKind: "returning_program",
          title: institution.officialName,
          detail: "Returning football program recorded with accurate status.",
          provider: options.provider,
          institutionId: institution.id,
          programId: upserted.record.id,
          ingestionJobId: job.id,
        });
        summary.exceptionsCreated += 1;
      }
      if (draft.programStatus === "provisional") {
        await options.store.insertException({
          exceptionKind: "provisional_membership",
          title: institution.officialName,
          detail: "Provisional membership is visible to operators and was not discarded.",
          provider: options.provider,
          institutionId: institution.id,
          programId: upserted.record.id,
          ingestionJobId: job.id,
        });
        summary.exceptionsCreated += 1;
      }
    }

    if (!page.nextPageToken) break;
    pageToken = page.nextPageToken;
  }

  await options.store.updateJob(job.id, {
    status: dryRun ? "dry_run_complete" : "completed",
    summary,
    finishedAt: now,
  });
  return summary;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function staticPageFetcher<T>(
  items: readonly T[],
  pageSize = 25,
): PageFetcher<T> {
  const pages = chunk([...items], pageSize);
  return async (pageToken) => {
    const index = pageToken ? Number(pageToken) : 0;
    const page = pages[index] ?? [];
    const next = index + 1 < pages.length ? String(index + 1) : null;
    return { items: page, nextPageToken: next, totalFromSource: items.length };
  };
}

export async function ingestReviewedOfficialSample(
  store: CollegeUniverseStore,
  options?: { dryRun?: boolean; now?: string },
): Promise<ImportSummary[]> {
  const institutionSummary = await ingestInstitutionPages({
    store,
    provider: "reviewed_official_sample",
    sourceVersion: REVIEWED_OFFICIAL_SAMPLE_VERSION,
    sourceUrl: REVIEWED_OFFICIAL_SAMPLE_SOURCES.ipeds,
    sourceTitle: "Reviewed official-source institution sample",
    dryRun: options?.dryRun,
    now: options?.now ?? REVIEWED_OFFICIAL_SAMPLE_RETRIEVED_AT,
    fetchPage: staticPageFetcher(REVIEWED_SAMPLE_INSTITUTIONS, 20),
  });

  const programSummary = await ingestAthleticProgramPages({
    store,
    provider: "reviewed_official_sample",
    sourceVersion: REVIEWED_OFFICIAL_SAMPLE_VERSION,
    sourceUrl: REVIEWED_OFFICIAL_SAMPLE_SOURCES.ncaa,
    sourceTitle: "Reviewed official-source athletics sample",
    dryRun: options?.dryRun,
    now: options?.now ?? REVIEWED_OFFICIAL_SAMPLE_RETRIEVED_AT,
    fetchPage: staticPageFetcher(
      [...REVIEWED_SAMPLE_PROGRAMS, ...REVIEWED_SAMPLE_NON_FOOTBALL_SPORTS],
      15,
    ),
  });

  if (!options?.dryRun) {
    for (const membership of REVIEWED_SAMPLE_MEMBERSHIPS) {
      const institutions = await store.listInstitutions();
      const aliases = await store.listAliases();
      const index = buildIdentityIndex(institutions, aliases);
      const match = resolveInstitutionIdentity(
        { officialName: membership.officialName, state: membership.state },
        index,
      );
      if (match.kind === "none") continue;
      await store.upsertMembership({
        institutionId: match.institution.id,
        governingBody: membership.governingBody,
        division: membership.division,
        subdivision: membership.subdivision,
        conference: membership.conference,
        membershipStatus: membership.membershipStatus,
        provisionalOrReclassifying: membership.provisionalOrReclassifying,
        source: membership.source,
        lastVerifiedAt: REVIEWED_OFFICIAL_SAMPLE_RETRIEVED_AT,
      });
    }
    for (const exception of REVIEWED_SAMPLE_EXCEPTIONS) {
      const institutions = await store.listInstitutions();
      const match = institutions.find(
        (row) =>
          row.officialName === exception.officialName &&
          row.state === exception.state,
      );
      await store.insertException({
        exceptionKind: exception.exceptionKind as ReconciliationExceptionKind,
        title: exception.title,
        detail: exception.detail,
        provider: "reviewed_official_sample",
        institutionId: match?.id ?? null,
      });
    }
  }

  return [institutionSummary, programSummary];
}

function catalogLevelToProgram(entry: {
  organizationName: string;
  canonicalLevel: string;
  divisionLabel: string;
  conference: string;
  state: string;
  sourceUrl: string;
  sourceCheckedAt: string;
  bestContactPathType: string;
}): AthleticProgramDraft {
  const map: Record<
    string,
    { body: AthleticProgramDraft["governingBody"]; division: string; subdivision: string | null }
  > = {
    college_fbs: { body: "ncaa", division: "I", subdivision: "FBS" },
    college_fcs: { body: "ncaa", division: "I", subdivision: "FCS" },
    college_d2: { body: "ncaa", division: "II", subdivision: null },
    college_d3: { body: "ncaa", division: "III", subdivision: null },
    naia: { body: "naia", division: "NAIA", subdivision: null },
    juco: { body: "njcaa", division: "NJCAA", subdivision: null },
    cccaa: { body: "cccaa", division: "CCCAA", subdivision: null },
  };
  const mapped = map[entry.canonicalLevel] ?? {
    body: "unknown" as const,
    division: "Unknown",
    subdivision: null,
  };
  return {
    officialName: entry.organizationName,
    state: entry.state,
    sport: "football",
    governingBody: mapped.body,
    division: mapped.division,
    subdivision: mapped.subdivision,
    conference: entry.conference,
    programStatus: "active",
    officialAthleticsUrl: entry.sourceUrl,
    recruitingQuestionnaireUrl:
      entry.bestContactPathType === "recruiting_questionnaire" ? entry.sourceUrl : null,
    staffPageUrl: entry.bestContactPathType === "staff_directory" ? entry.sourceUrl : null,
    sportPageUrl: entry.bestContactPathType === "program_page" ? entry.sourceUrl : null,
    verificationStatus: "verified",
    lastVerifiedAt: entry.sourceCheckedAt,
  };
}

export async function ingestLegacyPublicRegistry(
  store: CollegeUniverseStore,
  options?: { dryRun?: boolean },
): Promise<ImportSummary> {
  const drafts = PUBLIC_COLLEGE_CATALOG.map(catalogLevelToProgram);
  return ingestAthleticProgramPages({
    store,
    provider: "legacy_public_registry",
    sourceVersion: "public-college-catalog-2026-08-09",
    sourceUrl: "https://www.ncaa.org/about-us/membership-directory/",
    sourceTitle: "Legacy public football registry compatibility adapter",
    dryRun: options?.dryRun,
    fetchPage: staticPageFetcher(drafts, 40),
  });
}

export function paginateScorecardResults(
  results: InstitutionDraft[],
  page: number,
  perPage: number,
): ProviderPage<InstitutionDraft> {
  const start = page * perPage;
  const items = results.slice(start, start + perPage);
  const next = start + perPage < results.length ? String(page + 1) : null;
  return { items, nextPageToken: next, totalFromSource: results.length };
}

export function mapScorecardRow(row: Record<string, unknown>): InstitutionDraft {
  const unitid = row.id != null ? String(row.id) : null;
  return {
    ipedsUnitid: unitid,
    scorecardId: unitid,
    opeid: typeof row["school.opeid"] === "string" ? row["school.opeid"] : null,
    officialName: String(row["school.name"] ?? "Unknown institution"),
    city: typeof row["school.city"] === "string" ? row["school.city"] : null,
    state: typeof row["school.state"] === "string" ? row["school.state"] : null,
    zipCode: typeof row["school.zip"] === "string" ? row["school.zip"] : null,
    country: "US",
    latitude:
      typeof row["location.lat"] === "number" ? row["location.lat"] : null,
    longitude:
      typeof row["location.lon"] === "number" ? row["location.lon"] : null,
    ownershipControl:
      row["school.ownership"] === 1
        ? "public"
        : row["school.ownership"] === 2
          ? "private_nonprofit"
          : row["school.ownership"] === 3
            ? "private_for_profit"
            : null,
    predominantDegree:
      typeof row["school.degrees_awarded.predominant"] === "number"
        ? String(row["school.degrees_awarded.predominant"])
        : null,
    institutionType:
      row["school.degrees_awarded.predominant"] === 2 ? "two_year" : "four_year",
    officialWebsite:
      typeof row["school.school_url"] === "string" ? row["school.school_url"] : null,
    studentPopulation:
      typeof row["latest.student.size"] === "number" ? row["latest.student.size"] : null,
    avgNetPrice:
      typeof row["latest.cost.avg_net_price.overall"] === "number"
        ? row["latest.cost.avg_net_price.overall"]
        : null,
    institutionStatus: row["school.operating"] === 0 ? "closed" : "current",
    accreditationStatus: "from_scorecard",
  };
}

export function createScorecardPageFetcher(options: {
  fetchImpl?: typeof fetch;
  apiKey: string;
  perPage?: number;
}): PageFetcher<InstitutionDraft> {
  const perPage = options.perPage ?? 100;
  const fetchImpl = options.fetchImpl ?? fetch;
  return async (pageToken) => {
    const page = pageToken ? Number(pageToken) : 0;
    const params = new URLSearchParams({
      api_key: options.apiKey,
      per_page: String(perPage),
      page: String(page),
      fields: [
        "id",
        "school.name",
        "school.city",
        "school.state",
        "school.zip",
        "school.ownership",
        "school.degrees_awarded.predominant",
        "school.school_url",
        "school.operating",
        "school.opeid",
        "location.lat",
        "location.lon",
        "latest.student.size",
        "latest.cost.avg_net_price.overall",
      ].join(","),
    });
    const response = await fetchImpl(
      `https://api.data.gov/ed/collegescorecard/v1/schools?${params.toString()}`,
      { headers: { Accept: "application/json" }, cache: "no-store" },
    );
    if (!response.ok) {
      throw new Error(`Scorecard HTTP ${response.status}`);
    }
    const body = (await response.json()) as {
      results?: Array<Record<string, unknown>>;
      metadata?: { total?: number; page?: number; per_page?: number };
    };
    const items = (body.results ?? []).map(mapScorecardRow);
    const total = body.metadata?.total ?? items.length;
    const next =
      (page + 1) * perPage < total ? String(page + 1) : null;
    return { items, nextPageToken: next, totalFromSource: total };
  };
}

export function currentInstitution(row: CollegeInstitutionRecord): boolean {
  return row.institutionStatus === "current" && row.isPublished;
}
