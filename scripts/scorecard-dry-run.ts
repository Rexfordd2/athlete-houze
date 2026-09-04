import { writeFileSync, statSync } from "node:fs";
import path from "node:path";
import { analyzeScorecardCsvFile } from "../src/lib/college-universe/scorecard-bulk";
import {
  SCORECARD_BULK_URL,
  SCORECARD_DATA_PAGE,
  SCORECARD_RELEASE_DATE,
} from "../src/lib/college-universe/official-sources";

const dir = path.join(process.cwd(), ".data", "college-universe-downloads");
const csv = path.join(dir, "Most-Recent-Cohorts-Institution.csv");
const zip = path.join(dir, "Most-Recent-Cohorts-Institution_06102026.zip");

async function main() {
  const analyzed = await analyzeScorecardCsvFile(csv);
  const report = {
    sourceUrl: SCORECARD_BULK_URL,
    dataPage: SCORECARD_DATA_PAGE,
    releaseDate: SCORECARD_RELEASE_DATE,
    zipBytes: statSync(zip).size,
    csvBytes: statSync(csv).size,
    sha256: "F56A181B000CA4914E924C16B6B81DCC656E25AEB2AC68AB7D271AC0F29FFD58",
    headerValidation: analyzed.headers,
    stats: analyzed.stats,
  };
  writeFileSync(path.join(dir, "scorecard-dry-run.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
