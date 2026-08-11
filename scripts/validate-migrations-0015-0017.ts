/**
 * Static validation of migrations 0015–0017 vs Drizzle schema exports.
 * No DB required. Run: node --import tsx scripts/validate-migrations-0015-0017.ts
 */
import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const migrationsDir = path.join(root, "src/db/migrations");
const journalPath = path.join(migrationsDir, "meta/_journal.json");

const REQUIRED_TAGS = [
  "0015_athlete_graph_progressive",
  "0016_support_team_collaboration",
  "0017_privacy_consent_and_dsar",
] as const;

type Finding = { level: "ok" | "warn" | "fail"; msg: string };
const findings: Finding[] = [];

function add(level: Finding["level"], msg: string) {
  findings.push({ level, msg });
}

function readSql(tag: string): string {
  const file = path.join(migrationsDir, `${tag}.sql`);
  if (!existsSync(file)) {
    add("fail", `Missing migration SQL: ${tag}.sql`);
    return "";
  }
  return readFileSync(file, "utf8");
}

const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
  entries: { idx: number; tag: string }[];
};

for (const tag of REQUIRED_TAGS) {
  const entry = journal.entries.find((e) => e.tag === tag);
  if (!entry) add("fail", `Journal missing tag ${tag}`);
  else add("ok", `Journal contains ${tag} at idx ${entry.idx}`);
  if (!existsSync(path.join(migrationsDir, `${tag}.sql`))) {
    add("fail", `SQL file missing for ${tag}`);
  } else {
    add("ok", `SQL file present: ${tag}.sql`);
  }
}

const sqlFiles = readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();
const journalTags = journal.entries.map((e) => e.tag);
for (const f of sqlFiles) {
  const tag = f.replace(/\.sql$/, "");
  if (!journalTags.includes(tag)) {
    add("fail", `Orphan SQL not in journal: ${f}`);
  }
}
for (const tag of journalTags) {
  if (!sqlFiles.includes(`${tag}.sql`)) {
    add("fail", `Journal tag missing SQL file: ${tag}`);
  }
}

const metaFiles = readdirSync(path.join(migrationsDir, "meta"));
const snapshots = metaFiles.filter((f) => f.endsWith("_snapshot.json"));
if (snapshots.length <= 1) {
  add(
    "warn",
    `Only ${snapshots.length} Drizzle snapshot(s) in meta/ (${snapshots.join(", ") || "none"}). Later migrations lack per-step snapshots — normal for hand-authored SQL but drizzle-kit generate diffs may drift.`,
  );
}

const sql15 = readSql("0015_athlete_graph_progressive");
const sql16 = readSql("0016_support_team_collaboration");
const sql17 = readSql("0017_privacy_consent_and_dsar");

function assertHas(sql: string, label: string, re: RegExp, failMsg: string) {
  if (!sql) return;
  if (re.test(sql)) add("ok", `${label}: ${failMsg.replace(/^Missing /, "found ")}`);
  else add("fail", `${label}: ${failMsg}`);
}

function assertNo(sql: string, label: string, re: RegExp, msg: string) {
  if (!sql) return;
  if (re.test(sql)) add("fail", `${label}: ${msg}`);
  else add("ok", `${label}: no ${msg}`);
}

// 0015 checks
assertNo(sql15, "0015", /\bDROP\s+TABLE\b/i, "destructive DROP TABLE");
assertNo(sql15, "0015", /\bDROP\s+COLUMN\b/i, "destructive DROP COLUMN");
assertNo(sql15, "0015", /\bTRUNCATE\b/i, "TRUNCATE");
assertHas(sql15, "0015", /CREATE TYPE[\s\S]*"athlete_graph_domain"/, "Missing athlete_graph_domain enum");
assertHas(sql15, "0015", /CREATE TABLE "athlete_observations"/, "Missing athlete_observations");
assertHas(sql15, "0015", /CREATE TABLE "athlete_stakeholder_links"/, "Missing athlete_stakeholder_links");
assertHas(sql15, "0015", /CREATE TABLE "athlete_graph_audit_events"/, "Missing athlete_graph_audit_events");
assertHas(sql15, "0015", /INSERT INTO "athlete_graph_attribute_definitions"/, "Missing catalog seed");
assertHas(
  sql15,
  "0015",
  /physical_capacity|movement_quality|game_processing|sport_skill_iq|recovery_availability|mindset_behavior|academic_life_stability|opportunity_identity/,
  "Missing eight-domain enum coverage",
);

const domainCount = (sql15.match(/'physical_capacity'|'movement_quality'|'game_processing'|'sport_skill_iq'|'recovery_availability'|'mindset_behavior'|'academic_life_stability'|'opportunity_identity'/g) || []).length;
add(domainCount >= 8 ? "ok" : "fail", `0015: domain enum literals counted in CREATE TYPE (~${domainCount} matches)`);

// 0016 checks
assertNo(sql16, "0016", /\bDROP\s+TABLE\b/i, "destructive DROP TABLE");
assertHas(sql16, "0016", /CREATE TABLE IF NOT EXISTS "athlete_stakeholder_invitations"/, "Missing invitations table");
assertHas(sql16, "0016", /authorized_domains/, "Missing authorized_domains column");
assertHas(sql16, "0016", /CREATE TABLE IF NOT EXISTS "athlete_support_check_ins"/, "Missing check-ins table");
assertHas(sql16, "0016", /ADD VALUE IF NOT EXISTS 'invite_issued'/, "Missing invite_issued audit enum value");

// 0017 checks
assertNo(sql17, "0017", /\bDROP\s+TABLE\b/i, "destructive DROP TABLE");
assertHas(sql17, "0017", /CREATE TABLE IF NOT EXISTS "consent_records"/, "Missing consent_records");
assertHas(sql17, "0017", /CREATE TABLE IF NOT EXISTS "data_subject_requests"/, "Missing data_subject_requests");
assertNo(sql17, "0017", /ON DELETE CASCADE/, "Unexpected CASCADE on privacy tables");

// FK style for 0015
const cascadeIn15 = (sql15.match(/ON DELETE cascade/gi) || []).length;
add(
  cascadeIn15 === 0 ? "ok" : "warn",
  `0015: ON DELETE cascade count = ${cascadeIn15} (plan prefers no action)`,
);

// Schema module presence
const schemaFiles = [
  "src/db/schema/athlete-graph.ts",
  "src/db/schema/privacy.ts",
  "src/db/schema/index.ts",
];
for (const f of schemaFiles) {
  const p = path.join(root, f);
  if (existsSync(p)) add("ok", `Schema present: ${f}`);
  else add("fail", `Schema missing: ${f}`);
}

const indexSrc = readFileSync(path.join(root, "src/db/schema/index.ts"), "utf8");
if (indexSrc.includes("./athlete-graph") && indexSrc.includes("./privacy")) {
  add("ok", "schema/index.ts exports athlete-graph and privacy");
} else {
  add("fail", "schema/index.ts missing athlete-graph or privacy export");
}

const graphSrc = readFileSync(path.join(root, "src/db/schema/athlete-graph.ts"), "utf8");
const privacySrc = readFileSync(path.join(root, "src/db/schema/privacy.ts"), "utf8");

const schemaExpect = [
  ["athleteGraphAttributeDefinitions|athlete_graph_attribute_definitions", graphSrc],
  ["athleteObservations|athlete_observations", graphSrc],
  ["athleteStakeholderLinks|athlete_stakeholder_links", graphSrc],
  ["athleteStakeholderInvitations|athlete_stakeholder_invitations", graphSrc],
  ["authorizedDomains|authorized_domains", graphSrc],
  ["consentRecords|consent_records", privacySrc],
  ["dataSubjectRequests|data_subject_requests", privacySrc],
] as const;

for (const [pat, src] of schemaExpect) {
  if (new RegExp(pat).test(src)) add("ok", `Schema symbol/table match: ${pat}`);
  else add("fail", `Schema drift suspected — missing: ${pat}`);
}

// Ordering: 0015 before 0016 before 0017 in journal
const i15 = journal.entries.findIndex((e) => e.tag === "0015_athlete_graph_progressive");
const i16 = journal.entries.findIndex((e) => e.tag === "0016_support_team_collaboration");
const i17 = journal.entries.findIndex((e) => e.tag === "0017_privacy_consent_and_dsar");
if (i15 >= 0 && i16 === i15 + 1 && i17 === i16 + 1) {
  add("ok", "Journal order: 0015 → 0016 → 0017 contiguous");
} else {
  add("fail", `Journal order unexpected: idx15=${i15} idx16=${i16} idx17=${i17}`);
}

const fails = findings.filter((f) => f.level === "fail");
const warns = findings.filter((f) => f.level === "warn");
const oks = findings.filter((f) => f.level === "ok");

console.log("--- migrations 0015–0017 static validation ---");
for (const f of findings) {
  console.log(`${f.level.toUpperCase()}: ${f.msg}`);
}
console.log(
  `SUMMARY ok=${oks.length} warn=${warns.length} fail=${fails.length}`,
);

if (fails.length) process.exit(1);
