/**
 * Parse public association membership directories into membership rows.
 *
 *   npx tsx scripts/ingest-public-membership.ts --p3-qa
 *   npx tsx scripts/ingest-public-membership.ts --p3-qa --apply
 *
 * Dry-run changes nothing. --apply upserts memberships for NCAA, NAIA, and
 * 3C2A when a row matches one current institution. It does not create
 * institutions or football programs. NJCAA stays unparsed when its directory
 * is still a JavaScript shell. PDF text extraction uses Python pypdf.
 */
import { execFile } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import Module from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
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

const execFileAsync = promisify(execFile);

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
      `REFUSE: membership ingestion is not the isolated QA database (${parsed.hostname.split(".")[0]}/${database || "none"})`,
    );
  }
}

async function fetchPublic(url: string): Promise<{ status: number; contentType: string; body: Buffer }> {
  const response = await fetch(url, {
    headers: { "user-agent": "athlete-houze-public-membership/1.0" },
    redirect: "follow",
  });
  return {
    status: response.status,
    contentType: response.headers.get("content-type") ?? "",
    body: Buffer.from(await response.arrayBuffer()),
  };
}

async function pdfText(bytes: Buffer): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "public-membership-"));
  const file = path.join(dir, "source.pdf");
  await writeFile(file, bytes);
  const { stdout } = await execFileAsync(
    "python3",
    [
      "-c",
      [
        "import sys",
        "from pypdf import PdfReader",
        "reader = PdfReader(sys.argv[1])",
        "sys.stdout.write('\\n'.join((page.extract_text() or '') for page in reader.pages))",
      ].join("\n"),
      file,
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  return stdout;
}

async function main() {
  if (!process.argv.includes("--p3-qa")) throw new Error("REFUSE: pass --p3-qa");
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL missing");
  assertP3QaCatalogTarget(url);
  const apply = process.argv.includes("--apply");

  const {
    PUBLIC_MEMBERSHIP_SOURCES,
    ingestPublicMembershipDirectory,
    njcaaDirectoryIsUnparsedShell,
    parseCccaaDirectoryText,
    parseNaiaInstitutionDirectory,
    parseNcaaMemberList,
  } = await import("../src/lib/college-universe/public-membership");
  const { getCollegeUniverseStore } = await import("../src/lib/college-universe/get-store");
  const { buildCollegeCoverageReport } = await import("../src/lib/college-universe/coverage");
  const postgres = (await import("postgres")).default;
  const sql = postgres(url, { max: 1, ssl: "require" });

  const counts = async () => {
    const [row] = await sql<{
      users: number;
      athletes: number;
      journal: number;
      institutions: number;
      programs: number;
      memberships: number;
    }[]>`
      select
        (select count(*)::int from users) as users,
        (select count(*)::int from athletes) as athletes,
        (select count(*)::int from drizzle.__drizzle_migrations) as journal,
        (select count(*)::int from college_universe_institutions) as institutions,
        (select count(*)::int from college_universe_athletic_programs) as programs,
        (select count(*)::int from college_universe_memberships) as memberships
    `;
    if (!row) throw new Error("REFUSE: counts missing");
    if (row.journal !== 43) throw new Error(`REFUSE: migration journal is ${row.journal}`);
    return row;
  };

  try {
    const before = await counts();
    const store = getCollegeUniverseStore();
    const ncaaResponse = await fetchPublic(PUBLIC_MEMBERSHIP_SOURCES.ncaaMemberList);
    if (ncaaResponse.status !== 200 || !ncaaResponse.contentType.includes("json")) {
      throw new Error(`NCAA member list was not JSON (${ncaaResponse.status})`);
    }
    const ncaa = parseNcaaMemberList(JSON.parse(ncaaResponse.body.toString("utf8")));

    let naiaText: string | null = null;
    let cccaaText: string | null = null;
    const extractorErrors: string[] = [];
    try {
      const naiaPdf = await fetchPublic(PUBLIC_MEMBERSHIP_SOURCES.naiaPdf);
      if (naiaPdf.status !== 200 || !naiaPdf.contentType.includes("pdf")) {
        extractorErrors.push(`NAIA PDF was ${naiaPdf.status} ${naiaPdf.contentType}`);
      } else {
        naiaText = await pdfText(naiaPdf.body);
      }
      const cccaaPdf = await fetchPublic(PUBLIC_MEMBERSHIP_SOURCES.cccaaPdf);
      if (cccaaPdf.status !== 200 || !cccaaPdf.contentType.includes("pdf")) {
        extractorErrors.push(`3C2A PDF was ${cccaaPdf.status} ${cccaaPdf.contentType}`);
      } else {
        cccaaText = await pdfText(cccaaPdf.body);
      }
    } catch (error) {
      extractorErrors.push(error instanceof Error ? error.message.slice(0, 240) : "PDF extractor failed");
    }

    const njcaa = await fetchPublic(PUBLIC_MEMBERSHIP_SOURCES.njcaaMembers);
    const njcaaShell = njcaaDirectoryIsUnparsedShell(njcaa.body.toString("utf8"));

    const jobs = [
      {
        provider: "ncaa" as const,
        releaseVersion: ncaa.releaseVersion ?? "unknown",
        sourceUrl: PUBLIC_MEMBERSHIP_SOURCES.ncaaMemberList,
        rows: ncaa.rows,
      },
      ...(naiaText
        ? [{
            provider: "naia" as const,
            releaseVersion: "2026-2027",
            sourceUrl: PUBLIC_MEMBERSHIP_SOURCES.naiaPdf,
            rows: parseNaiaInstitutionDirectory(naiaText).rows,
          }]
        : []),
      ...(cccaaText
        ? [{
            provider: "cccaa" as const,
            releaseVersion: "2026-27",
            sourceUrl: PUBLIC_MEMBERSHIP_SOURCES.cccaaPdf,
            rows: parseCccaaDirectoryText(cccaaText).rows,
          }]
        : []),
    ];

    const results = [];
    for (const job of jobs) {
      results.push(await ingestPublicMembershipDirectory(store, { ...job, dryRun: !apply }));
    }
    const after = await counts();
    const preserved =
      after.users === before.users &&
      after.athletes === before.athletes &&
      after.journal === before.journal &&
      after.institutions === before.institutions &&
      after.programs === before.programs;
    if (!preserved) {
      throw new Error("REFUSE: membership ingestion changed QA people, journal, institutions, or programs");
    }
    const report = await buildCollegeCoverageReport(store);
    if (report.footballUniverseReady) {
      throw new Error("REFUSE: membership ingestion marked the football universe ready");
    }
    console.log(JSON.stringify({
      apply,
      before,
      after,
      preserved,
      footballUniverseReady: report.footballUniverseReady,
      ncaaRejected: ncaa.rejected,
      results,
      njcaa: {
        status: njcaa.status,
        shell: njcaaShell,
        parsed: false,
        reason: njcaaShell
          ? "The NJCAA member directory HTML is a client shell with no member rows. The shipped script bundle has no public member API. Membership stays unparsed."
          : "The NJCAA directory HTML was not the expected shell. It was not parsed.",
      },
      extractorErrors,
    }, null, 2));
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message.slice(0, 500) : error);
  process.exit(1);
});
