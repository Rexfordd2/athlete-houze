import type { AthleticProgramDraft, GoverningBody, ProgramStatus } from "./types";
import { COLLEGE_UNIVERSE_IMPORTER_VERSION } from "./types";
import { buildIdentityIndex, resolveInstitutionIdentity } from "./identity";
import type { CollegeUniverseStore } from "./store.types";
import { SOURCE_ROLE_BY_PROVIDER } from "./official-sources";

export type FootballSponsorshipSnapshotRow = {
  officialName: string;
  state: string | null;
  ipedsUnitid: string | null;
  opeid: string | null;
  governingBody: GoverningBody;
  division: string | null;
  subdivision: string | null;
  conference: string | null;
  programStatus: ProgramStatus;
  announcedStartSeason: string | null;
  officialAthleticsUrl: string | null;
  sportPageUrl: string | null;
  sourceUrl: string;
  confidence: "high" | "medium" | "low";
};

export type FootballSponsorshipSnapshot = {
  provider: GoverningBody | "ncaa" | "naia" | "njcaa" | "cccaa";
  datasetName: string;
  releaseVersion: string;
  sourceUrl: string;
  retrievedAt: string;
  verifiedAt: string | null;
  rows: FootballSponsorshipSnapshotRow[];
};

export type SnapshotReconcileResult = {
  imported: number;
  mapped: number;
  unresolved: number;
  duplicates: number;
  rejected: number;
};

const REQUIRED = [
  "officialName",
  "governingBody",
  "sourceUrl",
] as const;

export function parseFootballSponsorshipSnapshot(
  payload: unknown,
): { ok: true; snapshot: FootballSponsorshipSnapshot } | { ok: false; error: string } {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "snapshot must be an object" };
  }
  const raw = payload as Record<string, unknown>;
  const provider = typeof raw.provider === "string" ? raw.provider : "";
  if (!["ncaa", "naia", "njcaa", "cccaa"].includes(provider)) {
    return { ok: false, error: "provider must be ncaa, naia, njcaa, or cccaa" };
  }
  if (!Array.isArray(raw.rows)) {
    return { ok: false, error: "rows must be an array" };
  }
  const rows: FootballSponsorshipSnapshotRow[] = [];
  for (const item of raw.rows) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const officialName = typeof row.officialName === "string" ? row.officialName.trim() : "";
    if (!officialName) continue;
    const governingBody = (typeof row.governingBody === "string" ? row.governingBody : provider) as GoverningBody;
    rows.push({
      officialName,
      state: typeof row.state === "string" ? row.state : null,
      ipedsUnitid: typeof row.ipedsUnitid === "string" ? row.ipedsUnitid : null,
      opeid: typeof row.opeid === "string" ? row.opeid : null,
      governingBody,
      division: typeof row.division === "string" ? row.division : null,
      subdivision: typeof row.subdivision === "string" ? row.subdivision : null,
      conference: typeof row.conference === "string" ? row.conference : null,
      programStatus: (typeof row.programStatus === "string" ? row.programStatus : "active") as ProgramStatus,
      announcedStartSeason: typeof row.announcedStartSeason === "string" ? row.announcedStartSeason : null,
      officialAthleticsUrl: typeof row.officialAthleticsUrl === "string" ? row.officialAthleticsUrl : null,
      sportPageUrl: typeof row.sportPageUrl === "string" ? row.sportPageUrl : null,
      sourceUrl: typeof row.sourceUrl === "string" ? row.sourceUrl : String(raw.sourceUrl ?? ""),
      confidence: row.confidence === "medium" || row.confidence === "low" ? row.confidence : "high",
    });
  }
  return {
    ok: true,
    snapshot: {
      provider: provider as FootballSponsorshipSnapshot["provider"],
      datasetName: typeof raw.datasetName === "string" ? raw.datasetName : "football-sponsorship",
      releaseVersion: typeof raw.releaseVersion === "string" ? raw.releaseVersion : "unknown",
      sourceUrl: typeof raw.sourceUrl === "string" ? raw.sourceUrl : "",
      retrievedAt: typeof raw.retrievedAt === "string" ? raw.retrievedAt : new Date().toISOString(),
      verifiedAt: typeof raw.verifiedAt === "string" ? raw.verifiedAt : null,
      rows,
    },
  };
}

export function snapshotRowToProgramDraft(
  row: FootballSponsorshipSnapshotRow,
): AthleticProgramDraft {
  return {
    ipedsUnitid: row.ipedsUnitid,
    officialName: row.officialName,
    state: row.state,
    sport: "football",
    genderCategory: "men",
    designation: "varsity",
    governingBody: row.governingBody,
    division: row.division,
    subdivision: row.subdivision,
    conference: row.conference,
    programStatus: row.programStatus,
    announcedStartSeason: row.announcedStartSeason,
    officialAthleticsUrl: row.officialAthleticsUrl,
    sportPageUrl: row.sportPageUrl,
    verificationStatus: row.confidence === "high" ? "verified" : "unverified",
    lastVerifiedAt: new Date().toISOString().slice(0, 10),
  };
}

export function countSnapshotDuplicates(rows: FootballSponsorshipSnapshotRow[]): number {
  const seen = new Set<string>();
  let duplicates = 0;
  for (const row of rows) {
    const key = `${row.ipedsUnitid ?? ""}|${row.officialName.toLowerCase()}|${row.state ?? ""}|${row.governingBody}`;
    if (seen.has(key)) duplicates += 1;
    else seen.add(key);
  }
  return duplicates;
}

export { REQUIRED as FOOTBALL_SNAPSHOT_REQUIRED_FIELDS };

export async function ingestFootballSponsorshipSnapshot(
  store: CollegeUniverseStore,
  payload: unknown,
  options?: { dryRun?: boolean },
): Promise<SnapshotReconcileResult & { provider: string; releaseVersion: string; rejected: number }> {
  const parsed = parseFootballSponsorshipSnapshot(payload);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }
  const dryRun = options?.dryRun ?? false;
  const duplicates = countSnapshotDuplicates(parsed.snapshot.rows);
  const institutions = await store.listInstitutions();
  const aliases = await store.listAliases();
  const index = buildIdentityIndex(institutions, aliases);
  let imported = 0;
  let mapped = 0;
  let unresolved = 0;
  const rejected = 0;

  for (const row of parsed.snapshot.rows) {
    imported += 1;
    const draft = snapshotRowToProgramDraft(row);
    const match = resolveInstitutionIdentity(draft, index);
    if (match.kind === "none") {
      unresolved += 1;
      if (!dryRun) {
        await store.insertException({
          exceptionKind: "unmatched_athletics_program",
          title: row.officialName,
          detail: "Official football snapshot row could not be attached to a canonical institution and was retained.",
          provider: parsed.snapshot.provider,
          sourceUrl: row.sourceUrl,
          payload: { row },
        });
      }
      continue;
    }
    mapped += 1;
    if (!dryRun) {
      await store.upsertProgram({
        ...draft,
        institutionId: match.institution.id,
        isPublished: true,
      });
    }
  }

  if (!dryRun) {
    await store.upsertCoverageManifest({
      provider: parsed.snapshot.provider,
      datasetName: parsed.snapshot.datasetName,
      releaseVersion: parsed.snapshot.releaseVersion,
      sourceUrl: parsed.snapshot.sourceUrl,
      sourceRole: SOURCE_ROLE_BY_PROVIDER[parsed.snapshot.provider] ?? "official_directory",
      importedRowCount: imported,
      canonicalMatches: mapped,
      createdRecords: mapped,
      unresolvedRecords: unresolved,
      rejectedRecords: rejected,
      startedAt: parsed.snapshot.retrievedAt,
      finishedAt: new Date().toISOString(),
      importerVersion: COLLEGE_UNIVERSE_IMPORTER_VERSION,
      status: "completed",
      summary: {
        duplicates,
        retrievedAt: parsed.snapshot.retrievedAt,
        verifiedAt: parsed.snapshot.verifiedAt,
      },
    });
  }

  return {
    provider: parsed.snapshot.provider,
    releaseVersion: parsed.snapshot.releaseVersion,
    imported,
    mapped,
    unresolved,
    duplicates,
    rejected,
  };
}
