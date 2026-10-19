/**
 * Schema-gated upgrade for migrations 0039–0042.
 *
 * Drizzle applies a file only when the newest journal created_at is older
 * than that file's journal timestamp. Existing databases were stamped with
 * Date.now(), which is newer than 0039–0042, so drizzle-kit migrate skips
 * them. This planner looks at schema objects and current file hashes instead.
 *
 * It does not rewrite journal rows, wipe a database, or target production.
 * The default invocation is inspection. Local apply is explicit.
 * Preview inspection requires a non-production attestation. Preview apply
 * stays closed until a separate authorization is passed in. This module
 * never reads that authorization from the environment.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  CUSTOMER_SPORT_CODES,
  ORIGINAL_ADDITIONAL_SPORT_CODES,
} from "@/lib/athlete-houze/customer-sports";

export const CANDIDATE_UPGRADE_TAGS = [
  "0039_research_saves_athlete_scope",
  "0040_athlete_additional_sports",
  "0041_primary_sport_explicit",
  "0042_additional_sport_catalog",
] as const;

export type CandidateUpgradeTag = (typeof CANDIDATE_UPGRADE_TAGS)[number];

/** Transaction-scoped advisory lock key for this upgrade only. */
export const CANDIDATE_UPGRADE_LOCK_KEY = 8390042;

/**
 * Journal `when` values in this repo stop at 1784000000042. A stamp above
 * this threshold was written with a wall clock, not the journal timestamp.
 */
export const WALL_CLOCK_CREATED_AT = 1_784_100_000_000;

const PRODUCTION_HOST_MARKERS = ["ep-rough-shadow-adoal8x9"];

/** Isolated football-beta Neon project. Not the production project. */
export const PREVIEW_QA_HOST_FAMILY = "ep-spring-base-atxgcqmq";
export const PREVIEW_QA_DIRECT_HOST = "ep-spring-base-atxgcqmq.c-9.us-east-1.aws.neon.tech";
export const PREVIEW_QA_DATABASE = "athlete_houze_football_beta_preview";
export const PRODUCTION_DATABASE_NAME = "neondb";
export const PREVIEW_NON_PRODUCTION_ASSERTION = "confirmed_non_production";
/**
 * Required only for a future authorized apply. Inspection never accepts this
 * value as permission to write, and this process does not set it.
 */
export const PREVIEW_UPGRADE_APPLY_AUTHORIZATION = "authorized_isolated_preview_0042";

const REQUIRED_0039_COLUMNS = [
  "college_universe_research_saves.athlete_id",
  "college_universe_verification_requests.athlete_id",
] as const;

const REQUIRED_0039_INDEXES = [
  "college_universe_research_saves_athlete_inst_uidx",
  "college_universe_research_saves_legacy_owner_inst_uidx",
  "college_universe_research_saves_athlete_idx",
  "college_universe_verification_athlete_open_uidx",
  "college_universe_verification_legacy_open_uidx",
  "college_universe_verification_requests_athlete_idx",
] as const;

const REQUIRED_0039_CONSTRAINTS = [
  "college_universe_research_saves_athlete_fk",
  "college_universe_verification_requests_athlete_fk",
] as const;

const REPLACED_0039_INDEX = "college_universe_research_saves_owner_inst_uidx";

const REQUIRED_0040_COLUMNS = [
  "athlete_additional_sports.id",
  "athlete_additional_sports.athlete_id",
  "athlete_additional_sports.sport_code",
  "athlete_additional_sports.role_code",
  "athlete_additional_sports.created_at",
] as const;

const REQUIRED_0040_INDEXES = [
  "athlete_additional_sports_athlete_sport_uidx",
  "athlete_additional_sports_athlete_idx",
] as const;

const REQUIRED_0040_CONSTRAINTS = [
  "athlete_additional_sports_athlete_fk",
  "athlete_additional_sports_code_chk",
] as const;

export class UpgradeRefuseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UpgradeRefuseError";
  }
}

export interface JournalStamp {
  hash: string;
  createdAt: number;
}

export interface PrimarySportColumn {
  nullable: boolean;
  columnDefault: string | null;
}

export interface CandidateSchemaSnapshot {
  athletesTable: boolean;
  researchSavesTable: boolean;
  verificationRequestsTable: boolean;
  columns: ReadonlySet<string>;
  indexes: ReadonlySet<string>;
  constraints: ReadonlySet<string>;
  primarySport: PrimarySportColumn | null;
  /** Null when the additional-sport check is absent. */
  additionalSportCheckCodes: readonly string[] | null;
  journal: readonly JournalStamp[];
}

export interface CandidateMigrationFile {
  tag: CandidateUpgradeTag;
  hash: string;
  when: number;
  statements: readonly string[];
}

export type StepAction = "apply" | "skip" | "refuse";

export interface UpgradeStep {
  tag: CandidateUpgradeTag;
  action: StepAction;
  reason: string;
}

export type UpgradeAction = "bootstrap" | "apply" | "skip" | "refuse";

export interface UpgradePlan {
  action: UpgradeAction;
  steps: UpgradeStep[];
  wallClockStamp: boolean;
  newestCreatedAt: number | null;
  journalRowCount: number;
  reasons: string[];
}

export type SchemaPiece = "complete" | "absent" | "partial";

function hasEvery(set: ReadonlySet<string>, values: readonly string[]): boolean {
  return values.every((value) => set.has(value));
}

function hasAny(set: ReadonlySet<string>, values: readonly string[]): boolean {
  return values.some((value) => set.has(value));
}

function sameCodeSet(left: readonly string[], right: readonly string[]): boolean {
  const a = [...left].sort();
  const b = [...right].sort();
  return a.length === b.length && a.every((code, index) => code === b[index]);
}

export function journalHasWallClock(journal: readonly JournalStamp[]): boolean {
  return journal.some((row) => row.createdAt > WALL_CLOCK_CREATED_AT);
}

export type UpgradeTargetClass = "local" | "preview" | "production" | "unknown" | "unconfigured";

export interface UpgradeAccessInput {
  host?: string | null;
  database?: string | null;
  pooled?: boolean;
  assertion?: string | null;
  applyRequested: boolean;
  applyAuthorization?: string | null;
}

export interface UpgradeAccessDecision {
  classification: UpgradeTargetClass;
  inspect: boolean;
  apply: boolean;
  reasons: string[];
}

function isLocalHost(host: string): boolean {
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "/var/run/postgresql" ||
    host.endsWith(".sock")
  );
}

export interface DatabaseLocator {
  host: string;
  database: string;
  pooled: boolean;
  user: string | null;
}

/**
 * Reads host, database, and pooler shape from a connection string.
 * The password is not returned and must not be logged by callers.
 */
export function parseDatabaseLocator(connectionString: string): DatabaseLocator {
  const trimmed = connectionString.trim();
  if (!/^postgres(?:ql)?:\/\//i.test(trimmed)) {
    throw new UpgradeRefuseError("REFUSE: connection string could not be parsed");
  }
  const withoutScheme = trimmed.replace(/^postgres(?:ql)?:\/\//i, "");
  const queryIndex = withoutScheme.indexOf("?");
  const beforeQuery = queryIndex === -1 ? withoutScheme : withoutScheme.slice(0, queryIndex);
  const params = new URLSearchParams(queryIndex === -1 ? "" : withoutScheme.slice(queryIndex + 1));
  const at = beforeQuery.lastIndexOf("@");
  const auth = at === -1 ? "" : beforeQuery.slice(0, at);
  const rest = at === -1 ? beforeQuery : beforeQuery.slice(at + 1);
  const slash = rest.indexOf("/");
  const hostPort = slash === -1 ? rest : rest.slice(0, slash);
  const database = decodeURIComponent((slash === -1 ? "" : rest.slice(slash + 1)).split("/")[0] ?? "")
    .trim()
    .toLowerCase();
  const user = auth
    ? decodeURIComponent(auth.includes(":") ? auth.slice(0, auth.indexOf(":")) : auth)
    : null;
  const socket = params.get("host")?.trim() ?? "";
  const socketHost = socket.startsWith("/") || socket.endsWith(".sock") ? socket.toLowerCase() : "";
  const host = (socketHost || hostPort.split(":")[0] || "").trim().toLowerCase();
  if (!host && !database) {
    throw new UpgradeRefuseError("REFUSE: connection string could not be parsed");
  }
  return {
    host,
    database,
    pooled: host.includes("-pooler"),
    user,
  };
}

/**
 * Decides whether a database may be inspected or migrated.
 *
 * Production is never opened. The known preview database may be inspected
 * when the operator attests it is non-production. Apply stays closed unless
 * a separate authorization value is present, the host is the direct endpoint,
 * and the caller asked to apply.
 */
export function decideUpgradeAccess(input: UpgradeAccessInput): UpgradeAccessDecision {
  const host = input.host?.trim().toLowerCase() ?? "";
  const database = input.database?.trim().toLowerCase() ?? "";
  const reasons: string[] = [];

  if (!host && !database) {
    return {
      classification: "unconfigured",
      inspect: false,
      apply: false,
      reasons: ["DATABASE_URL is not configured; preview schema was not read"],
    };
  }

  const production =
    PRODUCTION_HOST_MARKERS.some((marker) => host.includes(marker)) ||
    database === PRODUCTION_DATABASE_NAME;
  if (production) {
    return {
      classification: "production",
      inspect: false,
      apply: false,
      reasons: ["REFUSE: production database is outside this upgrade"],
    };
  }

  const pooled = input.pooled === true || host.includes("-pooler");
  const preview =
    host.includes(PREVIEW_QA_HOST_FAMILY) &&
    host.endsWith(".neon.tech") &&
    database === PREVIEW_QA_DATABASE;
  if (preview) {
    const attested = input.assertion?.trim() === PREVIEW_NON_PRODUCTION_ASSERTION;
    if (!attested) {
      reasons.push(
        "REFUSE: preview inspection requires PREVIEW_DATABASE_ASSERTION=confirmed_non_production",
      );
    }
    const direct = host === PREVIEW_QA_DIRECT_HOST && !pooled;
    const authorized =
      input.applyRequested &&
      input.applyAuthorization?.trim() === PREVIEW_UPGRADE_APPLY_AUTHORIZATION &&
      attested &&
      direct;
    if (input.applyRequested && !authorized) {
      reasons.push(
        "REFUSE: preview apply stays closed until a separate authorization and the direct preview endpoint",
      );
    }
    if (input.applyRequested && pooled) {
      reasons.push("REFUSE: schema changes require the direct preview endpoint, not the pooler");
    }
    return {
      classification: "preview",
      inspect: attested,
      apply: authorized,
      reasons,
    };
  }

  if (isLocalHost(host)) {
    return {
      classification: "local",
      inspect: true,
      apply: input.applyRequested,
      reasons: input.applyRequested ? [] : ["inspection only"],
    };
  }

  return {
    classification: "unknown",
    inspect: false,
    apply: false,
    reasons: ["REFUSE: target is not the local disposable database or the isolated preview database"],
  };
}

export function assertDisposableLocalTarget(host: string | null | undefined): void {
  const value = (host ?? "").trim().toLowerCase();
  const local =
    value === "" ||
    value === "localhost" ||
    value === "127.0.0.1" ||
    value === "::1" ||
    value === "/var/run/postgresql" ||
    value.endsWith(".sock");
  if (local) return;
  if (
    PRODUCTION_HOST_MARKERS.some((marker) => value.includes(marker)) ||
    value.includes("neon.tech")
  ) {
    throw new UpgradeRefuseError(
      "REFUSE: hosted database; this upgrade does not run against production or preview",
    );
  }
  throw new UpgradeRefuseError("REFUSE: target is not a local disposable database");
}

/** Inspection is the default. Apply must be requested alone. */
export function resolveUpgradeInvocation(argv: readonly string[]): { apply: boolean } {
  const apply = argv.includes("--apply");
  const inspect = argv.includes("--inspect");
  if (apply && inspect) {
    throw new UpgradeRefuseError("REFUSE: pass only one of --apply or --inspect");
  }
  return { apply };
}

export function classify0039(snapshot: CandidateSchemaSnapshot): SchemaPiece {
  const complete =
    hasEvery(snapshot.columns, REQUIRED_0039_COLUMNS) &&
    hasEvery(snapshot.indexes, REQUIRED_0039_INDEXES) &&
    hasEvery(snapshot.constraints, REQUIRED_0039_CONSTRAINTS) &&
    !snapshot.indexes.has(REPLACED_0039_INDEX);
  if (complete) return "complete";
  const any =
    hasAny(snapshot.columns, REQUIRED_0039_COLUMNS) ||
    hasAny(snapshot.indexes, REQUIRED_0039_INDEXES) ||
    hasAny(snapshot.constraints, REQUIRED_0039_CONSTRAINTS);
  if (!any) return "absent";
  return "partial";
}

export function classify0040(snapshot: CandidateSchemaSnapshot): SchemaPiece {
  const complete =
    hasEvery(snapshot.columns, REQUIRED_0040_COLUMNS) &&
    hasEvery(snapshot.indexes, REQUIRED_0040_INDEXES) &&
    hasEvery(snapshot.constraints, REQUIRED_0040_CONSTRAINTS);
  if (complete) return "complete";
  const any =
    hasAny(snapshot.columns, REQUIRED_0040_COLUMNS) ||
    hasAny(snapshot.indexes, REQUIRED_0040_INDEXES) ||
    snapshot.constraints.has("athlete_additional_sports_athlete_fk") ||
    snapshot.constraints.has("athlete_additional_sports_code_chk");
  return any ? "partial" : "absent";
}

export function classify0041(snapshot: CandidateSchemaSnapshot): SchemaPiece {
  const column = snapshot.primarySport;
  if (!column) return "absent";
  if (column.nullable && !column.columnDefault) return "complete";
  return "absent";
}

export function classify0042(snapshot: CandidateSchemaSnapshot): SchemaPiece {
  if (classify0040(snapshot) !== "complete") return "absent";
  const codes = snapshot.additionalSportCheckCodes;
  if (!codes) return "partial";
  if (CUSTOMER_SPORT_CODES.every((code) => codes.includes(code))) return "complete";
  if (sameCodeSet(codes, ORIGINAL_ADDITIONAL_SPORT_CODES)) return "absent";
  return "partial";
}

function classify(tag: CandidateUpgradeTag, snapshot: CandidateSchemaSnapshot): SchemaPiece {
  if (tag === "0039_research_saves_athlete_scope") return classify0039(snapshot);
  if (tag === "0040_athlete_additional_sports") return classify0040(snapshot);
  if (tag === "0041_primary_sport_explicit") return classify0041(snapshot);
  return classify0042(snapshot);
}

function isCleanDatabase(snapshot: CandidateSchemaSnapshot): boolean {
  return (
    snapshot.journal.length === 0 &&
    !snapshot.athletesTable &&
    !snapshot.researchSavesTable &&
    !snapshot.verificationRequestsTable &&
    classify0039(snapshot) === "absent" &&
    classify0040(snapshot) === "absent"
  );
}

function prerequisitesReady(snapshot: CandidateSchemaSnapshot): string | null {
  if (!snapshot.athletesTable || !snapshot.primarySport) {
    return "athletes.primary_sport is missing; refusing to guess an earlier schema";
  }
  if (!snapshot.researchSavesTable || !snapshot.verificationRequestsTable) {
    return "college research tables are missing; refusing to apply 0039 onto an unknown schema";
  }
  return null;
}

export function splitMigrationStatements(body: string): string[] {
  return body
    .split(/-->\s*statement-breakpoint/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function loadCandidateUpgradeFiles(
  repoRoot = process.cwd(),
): CandidateMigrationFile[] {
  const journal = JSON.parse(
    readFileSync(path.join(repoRoot, "src/db/migrations/meta/_journal.json"), "utf8"),
  ) as { entries: Array<{ tag: string; when: number }> };
  return CANDIDATE_UPGRADE_TAGS.map((tag) => {
    const entry = journal.entries.find((row) => row.tag === tag);
    if (!entry) throw new UpgradeRefuseError(`REFUSE: journal is missing ${tag}`);
    const body = readFileSync(path.join(repoRoot, "src/db/migrations", `${tag}.sql`), "utf8");
    const statements = splitMigrationStatements(body);
    if (statements.length === 0) {
      throw new UpgradeRefuseError(`REFUSE: ${tag} has no statements`);
    }
    return {
      tag,
      hash: createHash("sha256").update(body).digest("hex"),
      when: entry.when,
      statements,
    };
  });
}

export function planCandidateUpgrade(
  snapshot: CandidateSchemaSnapshot,
  files: readonly CandidateMigrationFile[],
): UpgradePlan {
  if (files.length !== CANDIDATE_UPGRADE_TAGS.length) {
    throw new UpgradeRefuseError("REFUSE: upgrade file set must be exactly 0039–0042");
  }
  for (const [index, tag] of CANDIDATE_UPGRADE_TAGS.entries()) {
    if (files[index]?.tag !== tag) {
      throw new UpgradeRefuseError("REFUSE: upgrade files must stay in dependency order");
    }
  }

  const newestCreatedAt = snapshot.journal.reduce<number | null>(
    (max, row) => (max == null || row.createdAt > max ? row.createdAt : max),
    null,
  );
  const base = {
    wallClockStamp: journalHasWallClock(snapshot.journal),
    newestCreatedAt,
    journalRowCount: snapshot.journal.length,
  };
  const hashes = new Set(snapshot.journal.map((row) => row.hash));

  if (isCleanDatabase(snapshot)) {
    return {
      action: "bootstrap",
      steps: [],
      reasons: ["empty database; apply the journal from 0000 in order"],
      ...base,
    };
  }

  if (snapshot.journal.length === 0) {
    return {
      action: "refuse",
      steps: [],
      reasons: ["schema exists without a migration journal; refusing an unknown database"],
      ...base,
    };
  }

  const prerequisite = prerequisitesReady(snapshot);
  if (prerequisite) {
    return { action: "refuse", steps: [], reasons: [prerequisite], ...base };
  }

  const steps: UpgradeStep[] = [];
  const reasons: string[] = [];
  for (const file of files) {
    const state = classify(file.tag, snapshot);
    const hashed = hashes.has(file.hash);
    if (state === "partial" || (hashed && state !== "complete")) {
      const reason =
        state === "partial"
          ? `${file.tag} is partially applied; refusing to repair it automatically`
          : `${file.tag} hash is stamped but the schema is not complete`;
      steps.push({ tag: file.tag, action: "refuse", reason });
      reasons.push(reason);
      continue;
    }
    if (state === "complete") {
      steps.push({
        tag: file.tag,
        action: "skip",
        reason: hashed
          ? "current hash is stamped and the schema matches"
          : "schema matches; existing journal rows are left unchanged",
      });
      continue;
    }
    steps.push({
      tag: file.tag,
      action: "apply",
      reason: "schema objects for this migration are absent",
    });
  }

  if (steps.some((step) => step.action === "refuse")) {
    return { action: "refuse", steps, reasons, ...base };
  }
  if (steps.every((step) => step.action === "skip")) {
    return {
      action: "skip",
      steps,
      reasons: ["candidate schema through 0042 is already present"],
      ...base,
    };
  }
  return {
    action: "apply",
    steps,
    reasons: steps.filter((step) => step.action === "apply").map((step) => step.reason),
    ...base,
  };
}
