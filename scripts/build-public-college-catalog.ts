/**
 * Operator-only generator for the public college catalog shipped to production.
 *
 * Reads the canonical football-contact-engine program registry (operator tooling,
 * never deployed), keeps only program-level public URLs, re-checks every source
 * over HTTP, and writes a public-safe TypeScript module into src/.
 *
 * Nothing personal ships: coach names, emails, phones and bulk contact exports
 * are dropped at the projection step, not filtered at render time.
 *
 * Usage: npx tsx scripts/build-public-college-catalog.ts [--limit N] [--concurrency N]
 */

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const CANONICAL = resolve(
  REPO_ROOT,
  "tools/football-contact-engine/data/program_registry/canonical",
);
const OUT_FILE = resolve(
  REPO_ROOT,
  "src/lib/athlete-houze/public-college-catalog.generated.ts",
);
const REPORT_FILE = resolve(
  REPO_ROOT,
  "tools/football-contact-engine/outputs/public_college_catalog_revalidation.csv",
);

const ENRICHMENT_BATCHES = [
  "football_contact_enrichment_batch_001.csv",
  "football_contact_enrichment_batch_002.csv",
  "football_contact_enrichment_batch_003.csv",
];

/** Contact readiness values that carry a football-specific public path. */
const READINESS_RANK: Record<string, number> = {
  verified_recruiting_questionnaire: 3,
  verified_staff_directory: 2,
  verified_football_page: 1,
};

const LEVEL_LABELS: Record<string, string> = {
  college_fbs: "NCAA Division I FBS",
  college_fcs: "NCAA Division I FCS",
  college_d2: "NCAA Division II",
  college_d3: "NCAA Division III",
  naia: "NAIA",
  juco: "NJCAA (junior college)",
  cccaa: "CCCAA (California community college)",
};

function parseCsv(input: string): Record<string, string>[] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const header = rows.shift();
  if (!header) return [];
  return rows
    .filter((r) => r.some((cell) => cell.trim()))
    .map((r) => {
      const record: Record<string, string> = {};
      header.forEach((key, index) => {
        record[key] = (r[index] ?? "").trim();
      });
      return record;
    });
}

function readCanonical(file: string): Record<string, string>[] {
  return parseCsv(readFileSync(resolve(CANONICAL, file), "utf8"));
}

type Candidate = {
  id: string;
  programId: string;
  organizationName: string;
  divisionLabel: string;
  canonicalLevel: string;
  conference: string;
  state: string;
  footballType: "tackle" | "flag" | "both";
  contactType: string;
  bestContactPathType: string;
  sourceUrl: string;
  athleticsUrl: string;
  readiness: string;
  verifiedAt: string;
  recheckDate: string;
};

/** Public display name — canonical institution name only, never a person. */
function cleanName(raw: string, level: string): string {
  const name = raw.replace(/\s+/g, " ").trim();
  if (!name) return "";
  // CCCAA/JUCO registry rows are often bare campus names.
  if ((level === "cccaa" || level === "juco") && !/college|university|institute/i.test(name)) {
    return `${name} College`;
  }
  return name;
}

function pickContactPath(row: Record<string, string>): {
  url: string;
  pathType: string;
  contactType: string;
} | null {
  const questionnaire = row.official_questionnaire_url?.trim();
  if (questionnaire && row.contact_readiness === "verified_recruiting_questionnaire") {
    return {
      url: questionnaire,
      pathType: "recruiting_questionnaire",
      contactType: "Official recruiting questionnaire",
    };
  }
  const staff = row.official_staff_directory_url?.trim();
  if (staff && row.contact_readiness === "verified_staff_directory") {
    return {
      url: staff,
      pathType: "staff_directory",
      contactType: "Football staff directory",
    };
  }
  const football = row.official_football_url?.trim();
  if (football && row.contact_readiness === "verified_football_page") {
    return {
      url: football,
      pathType: "football_program_page",
      contactType: "Official football program page",
    };
  }
  return null;
}

function buildCandidates(): Candidate[] {
  const programs = new Map<string, Record<string, string>>();
  for (const row of readCanonical("active_football_programs.csv")) {
    if (!row.program_id) continue;
    programs.set(row.program_id, row);
  }
  if (programs.size < 500) {
    throw new Error(`program registry join failed: only ${programs.size} programs parsed`);
  }

  const seenUrl = new Set<string>();
  const candidates: Candidate[] = [];

  for (const file of ENRICHMENT_BATCHES) {
    for (const row of readCanonical(file)) {
      if (!row.program_id) continue;
      if (!READINESS_RANK[row.contact_readiness]) continue;
      if (row.manual_review_reason) continue;

      const program = programs.get(row.program_id);
      if (!program) continue;
      if (program.program_status !== "active") continue;
      if (program.membership_status !== "active") continue;
      if (program.country !== "US") continue;

      const path = pickContactPath(row);
      if (!path) continue;
      if (!/^https?:\/\//i.test(path.url)) continue;
      if (seenUrl.has(path.url)) continue;
      seenUrl.add(path.url);

      const level = row.canonical_level || program.canonical_level;
      const name = cleanName(
        program.public_display_name || program.canonical_institution_name || row.canonical_institution_name,
        level,
      );
      if (!name) continue;

      const footballType = (program.football_type || "tackle") as Candidate["footballType"];

      candidates.push({
        id: `pcc-${row.program_id}`,
        programId: row.program_id,
        organizationName: name,
        divisionLabel: LEVEL_LABELS[level] ?? "College football program",
        canonicalLevel: level,
        conference: row.conference || program.conference || "",
        state: row.state || program.state_province || "",
        footballType: footballType === "flag" || footballType === "both" ? footballType : "tackle",
        contactType: path.contactType,
        bestContactPathType: path.pathType,
        sourceUrl: path.url,
        athleticsUrl: row.official_athletics_url || program.athletics_url || "",
        readiness: row.contact_readiness,
        verifiedAt: row.verified_timestamp,
        recheckDate: row.recheck_date,
      });
    }
  }

  // Deterministic ordering: strongest evidence, then division, then name.
  candidates.sort((a, b) => {
    const rank = (READINESS_RANK[b.readiness] ?? 0) - (READINESS_RANK[a.readiness] ?? 0);
    if (rank !== 0) return rank;
    if (a.canonicalLevel !== b.canonicalLevel) {
      return a.canonicalLevel.localeCompare(b.canonicalLevel);
    }
    return a.organizationName.localeCompare(b.organizationName);
  });

  return candidates;
}

const SOFT_404_MARKERS = [
  "page not found",
  "page cannot be found",
  "page you requested",
  "404 error",
  "error 404",
  "not found on this server",
  "this page doesn't exist",
  "this page does not exist",
  "sorry, we couldn",
];

type CheckResult = {
  ok: boolean;
  status: number;
  finalUrl: string;
  reason: string;
};

async function checkUrl(url: string): Promise<CheckResult> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(20_000),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; AthleteHouzePublicSourceCheck/1.0; +https://athletehouze.com)",
          Accept: "text/html,application/xhtml+xml",
        },
      });
      const finalUrl = res.url || url;
      if (!res.ok) {
        return { ok: false, status: res.status, finalUrl, reason: `http_${res.status}` };
      }
      const body = (await res.text()).slice(0, 20_000).toLowerCase();
      const marker = SOFT_404_MARKERS.find((m) => body.includes(m));
      if (marker) {
        return { ok: false, status: res.status, finalUrl, reason: "soft_404" };
      }
      if (body.length < 400) {
        return { ok: false, status: res.status, finalUrl, reason: "empty_body" };
      }
      return { ok: true, status: res.status, finalUrl, reason: "ok" };
    } catch (error) {
      if (attempt === 1) {
        const message = error instanceof Error ? error.name : "unknown";
        return { ok: false, status: 0, finalUrl: url, reason: `fetch_${message}` };
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return { ok: false, status: 0, finalUrl: url, reason: "fetch_failed" };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

function tsString(value: string): string {
  return JSON.stringify(value);
}

function isoDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

async function main() {
  const args = process.argv.slice(2);
  const limitArg = args.indexOf("--limit");
  const concurrencyArg = args.indexOf("--concurrency");
  const limit = limitArg >= 0 ? Number.parseInt(args[limitArg + 1], 10) : Infinity;
  const concurrency =
    concurrencyArg >= 0 ? Number.parseInt(args[concurrencyArg + 1], 10) : 12;

  const all = buildCandidates();
  const candidates = Number.isFinite(limit) ? all.slice(0, limit) : all;
  console.log(`candidates: ${candidates.length} (of ${all.length} eligible)`);

  let done = 0;
  const checked = await mapWithConcurrency(candidates, concurrency, async (candidate) => {
    const result = await checkUrl(candidate.sourceUrl);
    done += 1;
    if (done % 25 === 0) console.log(`  checked ${done}/${candidates.length}`);
    return { candidate, result };
  });

  const reportRows = ["program_id,organization,source_url,status,reason,final_url"];
  for (const { candidate, result } of checked) {
    reportRows.push(
      [
        candidate.programId,
        `"${candidate.organizationName.replace(/"/g, '""')}"`,
        candidate.sourceUrl,
        String(result.status),
        result.reason,
        result.finalUrl,
      ].join(","),
    );
  }
  writeFileSync(REPORT_FILE, `${reportRows.join("\n")}\n`, "utf8");

  const live = checked.filter((row) => row.result.ok);
  const dropped = checked.length - live.length;
  console.log(`live: ${live.length}  dropped: ${dropped}`);

  const checkedAt = new Date().toISOString().slice(0, 10);
  const entries = live.map(({ candidate, result }) => {
    const verifiedAt = isoDate(candidate.verifiedAt) || checkedAt;
    return `  {
    id: ${tsString(candidate.id)},
    organizationName: ${tsString(candidate.organizationName)},
    divisionLabel: ${tsString(candidate.divisionLabel)},
    canonicalLevel: ${tsString(candidate.canonicalLevel)},
    conference: ${tsString(candidate.conference)},
    state: ${tsString(candidate.state)},
    footballType: ${tsString(candidate.footballType)},
    contactType: ${tsString(candidate.contactType)},
    bestContactPathType: ${tsString(candidate.bestContactPathType)},
    sourceUrl: ${tsString(result.finalUrl.startsWith("http") ? result.finalUrl : candidate.sourceUrl)},
    registryVerifiedAt: ${tsString(verifiedAt)},
    sourceCheckedAt: ${tsString(checkedAt)},
    recheckAfter: ${tsString(isoDate(candidate.recheckDate))},
    readiness: ${tsString(candidate.readiness)},
  },`;
  });

  const byLevel = new Map<string, number>();
  for (const { candidate } of live) {
    byLevel.set(candidate.canonicalLevel, (byLevel.get(candidate.canonicalLevel) ?? 0) + 1);
  }
  const levelSummary = [...byLevel.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([level, count]) => ` * - ${level}: ${count}`)
    .join("\n");

  const file = `/**
 * GENERATED FILE — do not edit by hand.
 * Run: npx tsx scripts/build-public-college-catalog.ts
 *
 * Public-safe projection of the canonical football-contact-engine program
 * registry. Program-level public URLs only: no coach names, no emails, no
 * phone numbers, no bulk contact export, no database identifiers beyond the
 * registry program slug.
 *
 * Every sourceUrl below returned HTTP 200 with real content on ${checkedAt}.
 * Rows whose official source 404'd, soft-404'd, or failed to resolve were
 * dropped by the generator rather than shipped as unverifiable.
 *
 * Coverage by level:
${levelSummary}
 */

export type PublicCollegeCatalogEntry = {
  id: string;
  organizationName: string;
  divisionLabel: string;
  canonicalLevel: string;
  conference: string;
  state: string;
  footballType: "tackle" | "flag" | "both";
  contactType: string;
  bestContactPathType: string;
  sourceUrl: string;
  registryVerifiedAt: string;
  sourceCheckedAt: string;
  recheckAfter: string;
  readiness: string;
};

export const PUBLIC_COLLEGE_CATALOG_CHECKED_AT = ${tsString(checkedAt)};

export const PUBLIC_COLLEGE_CATALOG: PublicCollegeCatalogEntry[] = [
${entries.join("\n")}
];
`;

  writeFileSync(OUT_FILE, file, "utf8");
  console.log(`wrote ${OUT_FILE}`);
  console.log(`report ${REPORT_FILE}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
