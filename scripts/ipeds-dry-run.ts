import { readFileSync, writeFileSync, statSync } from "node:fs";
import path from "node:path";
import { analyzeIpedsHdCsv } from "../src/lib/college-universe/ipeds-directory";

const dir = path.join(process.cwd(), ".data", "college-universe-downloads");
const csv = path.join(dir, "HD2024.csv");
const zip = path.join(dir, "HD2024.zip");
const analyzed = analyzeIpedsHdCsv(readFileSync(csv, "utf8"));
const report = {
  sourceUrl: "https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip",
  dataPage: "https://nces.ed.gov/ipeds/datacenter/DataFiles.aspx?rtid=7",
  discoveredYear: 2024,
  lastModified: "Sun, 21 Sep 2025 20:40:58 GMT",
  zipBytes: statSync(zip).size,
  csvBytes: statSync(csv).size,
  sha256: "D98425C123D7C0E872AEC6E83960DFB501884818BF17385C340790F3D1F28345",
  headerValidation: analyzed.headers,
  totalSourceRows: analyzed.totalSourceRows,
  validRows: analyzed.validRows,
  rejectedRows: analyzed.rejectedRows,
};
writeFileSync(path.join(dir, "ipeds-dry-run.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
