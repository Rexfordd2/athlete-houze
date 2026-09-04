import type { SourceRole } from "./types";

export const SCORECARD_DATA_PAGE = "https://collegescorecard.ed.gov/data/";
export const SCORECARD_BULK_URL =
  "https://ed-public-download.scorecard.network/downloads/Most-Recent-Cohorts-Institution_06102026.zip";
export const SCORECARD_RELEASE_DATE = "2026-06-10";
export const SCORECARD_DATASET_NAME = "Most-Recent-Cohorts-Institution";
export const SCORECARD_CSV_NAME = "Most-Recent-Cohorts-Institution.csv";

export const IPEDS_DATA_PAGE =
  "https://nces.ed.gov/ipeds/datacenter/DataFiles.aspx?rtid=7";
export const IPEDS_HD_URL_FOR_YEAR = (year: number) =>
  `https://nces.ed.gov/ipeds/datacenter/data/HD${year}.zip`;

export const EADA_DATA_PAGE =
  "https://ope.ed.gov/athletics/public/html/datafile/datafile.list.html";
export const EADA_FILE_LIST_API = "https://ope.ed.gov/athletics/api/dataFiles/fileList";
export const EADA_FILE_DOWNLOAD_API = (fileName: string) =>
  `https://ope.ed.gov/athletics/api/dataFiles/file?fileName=${encodeURIComponent(fileName)}`;

export const NCAA_MEMBERSHIP_PAGE = "https://www.ncaa.org/about-us/membership-directory/";
export const NCAA_SPONSORSHIP_PAGE =
  "https://www.ncaa.org/about-us/membership-directory/membership-composition-and-sport-sponsorship/";
export const NAIA_INSTITUTIONS_PDF =
  "https://www.naia.org/wp-content/uploads/2026/07/2026-2027_NAIA_Institutions.pdf";
export const NJCAA_MEMBERS_PAGE = "https://www.njcaa.org/member_colleges/directory/members";
export const CCCAA_PAGE = "https://www.cccaasports.org/";

export const SOURCE_ROLE_BY_PROVIDER: Record<string, SourceRole> = {
  college_scorecard: "official_bulk",
  ipeds: "official_directory",
  eada: "official_bulk",
  ncaa: "official_directory",
  naia: "official_directory",
  njcaa: "official_directory",
  cccaa: "official_directory",
  reviewed_official_sample: "reviewed_correction",
  legacy_public_registry: "legacy_compatibility",
};

export async function discoverNewestIpedsHdZip(options?: {
  fetchImpl?: typeof fetch;
  startYear?: number;
}): Promise<{ year: number; url: string; bytes: number; lastModified: string | null }> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const start = options?.startYear ?? new Date().getUTCFullYear();
  for (let year = start; year >= start - 6; year -= 1) {
    const url = IPEDS_HD_URL_FOR_YEAR(year);
    const response = await fetchImpl(url, { method: "HEAD", redirect: "follow" });
    if (response.ok) {
      return {
        year,
        url,
        bytes: Number(response.headers.get("content-length") ?? "0"),
        lastModified: response.headers.get("last-modified"),
      };
    }
  }
  throw new Error("No official IPEDS HD zip responded to discovery HEAD requests");
}

export type EadaFileListItem = {
  FileName: string;
  LinkName: string;
  Description: string;
  Year: number;
  Format: string;
};

export async function discoverNewestEadaZip(options?: {
  fetchImpl?: typeof fetch;
}): Promise<EadaFileListItem> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const response = await fetchImpl(EADA_FILE_LIST_API, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`EADA file list HTTP ${response.status}`);
  }
  const files = (await response.json()) as EadaFileListItem[];
  const sportLevel = files
    .filter((file) => /EADA_\d{4}-\d{4}\.zip/i.test(file.FileName))
    .sort((a, b) => b.Year - a.Year);
  const newest = sportLevel[0] ?? files.sort((a, b) => b.Year - a.Year)[0];
  if (!newest) throw new Error("EADA file list was empty");
  return newest;
}
