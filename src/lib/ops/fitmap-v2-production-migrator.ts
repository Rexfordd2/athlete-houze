/**
 * Guarded FitMap v2 production migrator (0033–0037 only).
 * Never prints DATABASE_URL or credentials. Never runs 0020 or 0028–0032.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

export const FITMAP_V2_MIGRATION_TAGS = [
  "0033_athlete_source_connections",
  "0034_football_identity_profile",
  "0035_program_football_observations",
  "0036_position_opportunity_and_momentum",
  "0037_message_studio_draft_triggers",
] as const;

export type FitmapV2MigrationTag = (typeof FITMAP_V2_MIGRATION_TAGS)[number];

export const EXCLUDED_PRODUCTION_MIGRATION_TAGS = [
  "0020_intelligence_spine",
  "0028_college_football_program_identity",
  "0029_college_football_program_sources",
  "0030_authenticated_profile_legal_consent",
  "0031_canonical_athlete_setup",
  "0032_authenticated_athlete_link_backfill",
] as const;

export const PRODUCTION_DIRECT_HOST =
  "ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech";
export const PRODUCTION_DIRECT_FINGERPRINT = "f4af6178121c";
export const PRODUCTION_DATABASE_NAME = "neondb";
export const PRODUCTION_PROJECT_ID = "spring-king-25884763";
export const PRODUCTION_BRANCH_ID = "br-wispy-mud-adomcgko";
export const PREVIEW_HOST_FAMILY = "ep-spring-base-atxgcqmq";
export const PRODUCTION_POOLED_FAMILY = "ep-rough-shadow-adoal8x9-pooler";

export const PREREQUISITE_TABLES = [
  "athletes",
  "users",
  "recruiting_board_sessions",
  "recruiting_messages",
  "recruiting_fitmap_program_profiles",
  "athlete_external_identities",
] as const;

export const INTELLIGENCE_SPINE_TABLES = [
  "athlete_external_identities",
  "app_reports",
  "intelligence_briefs",
  "intelligence_snapshots",
  "app_report_audit_events",
] as const;

export const REQUIRED_RUNTIME_COLUMNS: ReadonlyArray<readonly [string, string]> = [
  ["users", "active_athlete_id"],
  ["athletes", "classification"],
  ["athletes", "primary_sport"],
  ["athletes", "position_code"],
  ["athletes", "home_state"],
];

export const MIGRATION_OBJECTS: Record<
  FitmapV2MigrationTag,
  { tables?: string[]; columns?: Array<readonly [string, string]>; checks?: string[] }
> = {
  "0033_athlete_source_connections": {
    tables: ["athlete_source_connect_intents"],
    columns: [
      ["athlete_external_identities", "consented_at"],
      ["athlete_external_identities", "backfill_consented_at"],
      ["athlete_external_identities", "disconnected_at"],
      ["athlete_external_identities", "last_sync_at"],
    ],
  },
  "0034_football_identity_profile": {
    tables: [
      "recruiting_football_identity_profiles",
      "recruiting_football_identity_ratings",
    ],
  },
  "0035_program_football_observations": {
    tables: ["recruiting_program_football_observations"],
  },
  "0036_position_opportunity_and_momentum": {
    tables: [
      "recruiting_position_opportunity_evidence",
      "recruiting_momentum_events",
    ],
    checks: [
      "recruiting_position_opportunity_owner_chk",
      "recruiting_momentum_events_owner_chk",
    ],
  },
  "0037_message_studio_draft_triggers": {
    tables: ["recruiting_message_draft_triggers"],
  },
};

export type MigratorMode = "production" | "rehearsal";

export interface ClassifiedDatabase {
  host: string;
  database: string;
  fingerprint: string;
  pooled: boolean;
  preview: boolean;
  loopback: boolean;
}

export interface ProductionAuthorization {
  approved: boolean;
  restorePoint: string;
}

export interface RehearsalTarget {
  projectId: string;
  parentBranchId: string;
  branchId: string;
  host: string;
}

export interface SchemaSnapshot {
  tables: Set<string>;
  columns: Set<string>;
  checks: Set<string>;
  journalHashes: Set<string>;
}

export type MigrationPlanAction = "skip" | "apply" | "fail";

export interface MigrationPlan {
  tag: FitmapV2MigrationTag;
  hash: string;
  action: MigrationPlanAction;
  reason: string;
}

export interface InspectedMigrationFile {
  tag: FitmapV2MigrationTag;
  hash: string;
  statements: string[];
}

export class MigratorRefuseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MigratorRefuseError";
  }
}

const FORBIDDEN_SQL = [
  { re: /\bDROP\s+TABLE\b/i, label: "DROP TABLE" },
  { re: /\bDROP\s+COLUMN\b/i, label: "DROP COLUMN" },
  { re: /\bTRUNCATE\b/i, label: "TRUNCATE" },
  { re: /\bDELETE\s+FROM\s+"?athletes"?\b/i, label: "DELETE FROM athletes" },
  { re: /\bDELETE\s+FROM\s+"?users"?\b/i, label: "DELETE FROM users" },
  { re: /\bUPDATE\s+"?athletes"?\b/i, label: "UPDATE athletes" },
  { re: /\bUPDATE\s+"?users"?\b/i, label: "UPDATE users" },
];

export function hostFingerprint(host: string): string {
  return createHash("sha256").update(host.trim().toLowerCase()).digest("hex").slice(0, 12);
}

export function classifyDatabaseUrl(url: string): ClassifiedDatabase {
  if (!url?.trim()) {
    throw new MigratorRefuseError("REFUSE: DATABASE_URL missing");
  }
  let parsed: URL;
  try {
    parsed = new URL(url.replace(/^postgresql:/i, "http:"));
  } catch {
    throw new MigratorRefuseError("REFUSE: DATABASE_URL is not a valid URL");
  }
  const host = parsed.hostname.toLowerCase();
  const database = decodeURIComponent((parsed.pathname || "").replace(/^\//, "").split("/")[0] || "");
  return {
    host,
    database,
    fingerprint: hostFingerprint(host),
    pooled: host.includes("-pooler"),
    preview: host.includes(PREVIEW_HOST_FAMILY),
    loopback: host === "localhost" || host === "127.0.0.1" || host === "::1",
  };
}

export function assertProductionDirectTarget(url: string): ClassifiedDatabase {
  const target = classifyDatabaseUrl(url);
  if (target.loopback) {
    throw new MigratorRefuseError("REFUSE: loopback is not production");
  }
  if (target.preview) {
    throw new MigratorRefuseError("REFUSE: preview host");
  }
  if (target.pooled || target.host.includes(PRODUCTION_POOLED_FAMILY)) {
    throw new MigratorRefuseError("REFUSE: pooled host");
  }
  if (target.host !== PRODUCTION_DIRECT_HOST) {
    throw new MigratorRefuseError("REFUSE: unknown or non-production Neon host");
  }
  if (target.fingerprint !== PRODUCTION_DIRECT_FINGERPRINT) {
    throw new MigratorRefuseError("REFUSE: direct-host fingerprint mismatch");
  }
  if (target.database !== PRODUCTION_DATABASE_NAME) {
    throw new MigratorRefuseError("REFUSE: unexpected database name");
  }
  return target;
}

export function assertRehearsalDirectTarget(
  url: string,
  rehearsal: RehearsalTarget,
): ClassifiedDatabase {
  const target = classifyDatabaseUrl(url);
  if (target.loopback) {
    throw new MigratorRefuseError("REFUSE: loopback is not a rehearsal target");
  }
  if (target.preview) {
    throw new MigratorRefuseError("REFUSE: preview host");
  }
  if (target.pooled) {
    throw new MigratorRefuseError("REFUSE: pooled host");
  }
  if (target.host === PRODUCTION_DIRECT_HOST) {
    throw new MigratorRefuseError("REFUSE: rehearsal mode cannot target production");
  }
  if (target.fingerprint === PRODUCTION_DIRECT_FINGERPRINT) {
    throw new MigratorRefuseError("REFUSE: rehearsal mode cannot target production fingerprint");
  }
  if (!target.host.endsWith(".neon.tech")) {
    throw new MigratorRefuseError("REFUSE: rehearsal host is not Neon");
  }
  if (target.database !== PRODUCTION_DATABASE_NAME) {
    throw new MigratorRefuseError("REFUSE: unexpected database name");
  }
  if (rehearsal.projectId !== PRODUCTION_PROJECT_ID) {
    throw new MigratorRefuseError("REFUSE: rehearsal project is not production project");
  }
  if (rehearsal.parentBranchId !== PRODUCTION_BRANCH_ID) {
    throw new MigratorRefuseError("REFUSE: rehearsal parent is not production branch");
  }
  if (!rehearsal.branchId.trim() || rehearsal.branchId === PRODUCTION_BRANCH_ID) {
    throw new MigratorRefuseError("REFUSE: invalid rehearsal branch id");
  }
  if (rehearsal.host.trim().toLowerCase() !== target.host) {
    throw new MigratorRefuseError("REFUSE: rehearsal host does not match DATABASE_URL host");
  }
  return target;
}

export function assertProductionAuthorization(
  auth: ProductionAuthorization,
  apply: boolean,
): void {
  if (!apply) return;
  if (auth.approved !== true) {
    throw new MigratorRefuseError("REFUSE: missing FITMAP_V2_PRODUCTION_CHANGE_APPROVED");
  }
  if (!auth.restorePoint.trim()) {
    throw new MigratorRefuseError("REFUSE: missing FITMAP_V2_RESTORE_POINT");
  }
}

export function assertRehearsalAuthorization(apply: boolean, approvedProduction: boolean): void {
  if (approvedProduction) {
    throw new MigratorRefuseError("REFUSE: production approval cannot be set in rehearsal mode");
  }
  if (apply) return;
}

export function sha256Hex(body: string | Buffer): string {
  return createHash("sha256").update(body).digest("hex");
}

export function splitMigrationStatements(body: string): string[] {
  return body
    .split(/-->\s*statement-breakpoint/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function assertMigrationSqlSafe(tag: string, body: string): void {
  for (const rule of FORBIDDEN_SQL) {
    if (rule.re.test(body)) {
      throw new MigratorRefuseError(`REFUSE: ${tag} contains ${rule.label}`);
    }
  }
  for (const excluded of EXCLUDED_PRODUCTION_MIGRATION_TAGS) {
    if (body.includes(excluded) || tag === excluded) {
      throw new MigratorRefuseError(`REFUSE: ${tag} references excluded migration ${excluded}`);
    }
  }
}

export function inspectMigrationFile(
  tag: FitmapV2MigrationTag,
  body: string,
): InspectedMigrationFile {
  if (!FITMAP_V2_MIGRATION_TAGS.includes(tag)) {
    throw new MigratorRefuseError(`REFUSE: unexpected migration tag ${tag}`);
  }
  assertMigrationSqlSafe(tag, body);
  const statements = splitMigrationStatements(body);
  if (statements.length === 0) {
    throw new MigratorRefuseError(`REFUSE: ${tag} has no statements`);
  }
  return { tag, hash: sha256Hex(body), statements };
}

export function loadMigrationFile(
  tag: FitmapV2MigrationTag,
  repoRoot = process.cwd(),
): InspectedMigrationFile {
  const filePath = path.join(repoRoot, "src/db/migrations", `${tag}.sql`);
  let body: string;
  try {
    body = readFileSync(filePath, "utf8");
  } catch {
    throw new MigratorRefuseError(`REFUSE: migration file missing ${tag}`);
  }
  return inspectMigrationFile(tag, body);
}

export function objectsPresent(
  tag: FitmapV2MigrationTag,
  snapshot: Pick<SchemaSnapshot, "tables" | "columns" | "checks">,
): { present: boolean; missing: string[] } {
  const spec = MIGRATION_OBJECTS[tag];
  const missing: string[] = [];
  for (const table of spec.tables ?? []) {
    if (!snapshot.tables.has(table)) missing.push(`table:${table}`);
  }
  for (const [table, column] of spec.columns ?? []) {
    if (!snapshot.columns.has(`${table}.${column}`)) missing.push(`column:${table}.${column}`);
  }
  for (const check of spec.checks ?? []) {
    if (!snapshot.checks.has(check)) missing.push(`check:${check}`);
  }
  return { present: missing.length === 0, missing };
}

export function planMigration(
  file: InspectedMigrationFile,
  snapshot: SchemaSnapshot,
): MigrationPlan {
  const hashed = snapshot.journalHashes.has(file.hash);
  const { present, missing } = objectsPresent(file.tag, snapshot);
  if (hashed && present) {
    return {
      tag: file.tag,
      hash: file.hash,
      action: "skip",
      reason: "exact hash present and expected objects exist",
    };
  }
  if (hashed && !present) {
    return {
      tag: file.tag,
      hash: file.hash,
      action: "fail",
      reason: `hash exists but schema objects missing: ${missing.join("|")}`,
    };
  }
  if (!hashed && present) {
    return {
      tag: file.tag,
      hash: file.hash,
      action: "fail",
      reason: "objects exist but hash absent; refuse silent stamp",
    };
  }
  return {
    tag: file.tag,
    hash: file.hash,
    action: "apply",
    reason: "hash absent and expected objects absent",
  };
}

export function assertPrerequisites(snapshot: SchemaSnapshot): void {
  const missingTables = PREREQUISITE_TABLES.filter((table) => !snapshot.tables.has(table));
  if (missingTables.length > 0) {
    throw new MigratorRefuseError(`REFUSE: missing prerequisite tables ${missingTables.join(",")}`);
  }
  const missingSpine = INTELLIGENCE_SPINE_TABLES.filter((table) => !snapshot.tables.has(table));
  if (missingSpine.length > 0) {
    throw new MigratorRefuseError(
      `STOP: 0020 Intelligence Spine objects missing (${missingSpine.join(",")}); do not repair automatically`,
    );
  }
  const missingCols = REQUIRED_RUNTIME_COLUMNS.filter(
    ([table, column]) => !snapshot.columns.has(`${table}.${column}`),
  );
  if (missingCols.length > 0) {
    throw new MigratorRefuseError(
      `REFUSE: missing 0030/0031-era columns ${missingCols.map(([t, c]) => `${t}.${c}`).join(",")}`,
    );
  }
}

export function containsExcludedMigration(tags: readonly string[]): boolean {
  return tags.some((tag) =>
    (EXCLUDED_PRODUCTION_MIGRATION_TAGS as readonly string[]).includes(tag),
  );
}

export function redactSecrets(text: string, url?: string): string {
  let out = text;
  if (url) {
    out = out.split(url).join("[redacted-database-url]");
  }
  out = out.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, "[redacted-database-url]");
  out = out.replace(/pk_(?:live|test)_[A-Za-z0-9_-]+/g, "pk_[redacted]");
  out = out.replace(/sk_(?:live|test)_[A-Za-z0-9_-]+/g, "sk_[redacted]");
  return out;
}

export function assertNoSecretLeak(text: string, url?: string): void {
  if (url && text.includes(url)) {
    throw new MigratorRefuseError("REFUSE: attempted to print DATABASE_URL");
  }
  if (/postgres(?:ql)?:\/\//i.test(text)) {
    throw new MigratorRefuseError("REFUSE: attempted to print a postgres URL");
  }
  if (/sk_(?:live|test)_[A-Za-z0-9_-]{8,}/.test(text) || /pk_(?:live|test)_[A-Za-z0-9_-]{8,}/.test(text)) {
    throw new MigratorRefuseError("REFUSE: attempted to print a Clerk key");
  }
}

export function parseMigratorArgs(argv: string[]): {
  dryRun: boolean;
  apply: boolean;
  rehearsal: boolean;
} {
  const dryRunFlag = argv.includes("--dry-run");
  const applyFlag = argv.includes("--apply");
  const rehearsal = argv.includes("--rehearsal");
  const apply = applyFlag && !dryRunFlag;
  const dryRun = !apply;
  return { dryRun, apply, rehearsal };
}

export interface MigratorDb {
  readSnapshot(): Promise<SchemaSnapshot>;
  applyMigration(file: InspectedMigrationFile): Promise<void>;
}

export async function runFitmapV2Plan(
  files: InspectedMigrationFile[],
  snapshot: SchemaSnapshot,
): Promise<MigrationPlan[]> {
  if (containsExcludedMigration(files.map((file) => file.tag))) {
    throw new MigratorRefuseError("REFUSE: excluded historical migration included");
  }
  if (files.length !== FITMAP_V2_MIGRATION_TAGS.length) {
    throw new MigratorRefuseError("REFUSE: migration set must be exactly 0033–0037");
  }
  for (const [index, tag] of FITMAP_V2_MIGRATION_TAGS.entries()) {
    if (files[index]?.tag !== tag) {
      throw new MigratorRefuseError("REFUSE: migration order must be exactly 0033–0037");
    }
  }
  assertPrerequisites(snapshot);
  return files.map((file) => planMigration(file, snapshot));
}

export async function applyFitmapV2Plan(
  plans: MigrationPlan[],
  files: InspectedMigrationFile[],
  db: MigratorDb,
): Promise<{ applied: FitmapV2MigrationTag[]; skipped: FitmapV2MigrationTag[] }> {
  const applied: FitmapV2MigrationTag[] = [];
  const skipped: FitmapV2MigrationTag[] = [];
  for (const plan of plans) {
    if (plan.action === "fail") {
      throw new MigratorRefuseError(`FAIL ${plan.tag}: ${plan.reason}`);
    }
    if (plan.action === "skip") {
      skipped.push(plan.tag);
      continue;
    }
    const file = files.find((entry) => entry.tag === plan.tag);
    if (!file) {
      throw new MigratorRefuseError(`FAIL ${plan.tag}: file missing from apply set`);
    }
    try {
      await db.applyMigration(file);
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      throw new MigratorRefuseError(
        `FAIL ${plan.tag}: ${redactSecrets(message)}; later migrations not applied`,
      );
    }
    applied.push(plan.tag);
  }
  return { applied, skipped };
}

export function safeTargetLog(target: ClassifiedDatabase, mode: MigratorMode): string[] {
  return [
    `mode=${mode}`,
    `host=${target.host}`,
    `database=${target.database}`,
    `host_fingerprint=${target.fingerprint}`,
    `pooled=${target.pooled}`,
    `preview=${target.preview}`,
  ];
}
