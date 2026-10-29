/**
 * Data-preserving upgrade for migrations 0039–0042 on a populated database.
 *
 * Drizzle applies a file only when the newest journal `created_at` is older
 * than that file's journal timestamp. Production was stamped with Date.now(),
 * which is newer than 0039–0042, so `drizzle-kit migrate` skips them. This
 * procedure applies those files from schema state and records each hash with
 * the journal `when` value. It does not rewrite older journal rows, because
 * those hashes were stamped by earlier production scripts and do not all match
 * the files drizzle-kit would execute.
 *
 * The empty-database P3 QA planner is not used here. Writes against the live
 * production endpoint are refused. A rehearsal must be a different Neon
 * endpoint branched from production branch br-wispy-mud-adomcgko.
 * The only authorized rehearsal branch is br-old-king-ad7nuvl7.
 */
import { createHash } from "node:crypto";
import {
  ORIGINAL_ADDITIONAL_SPORT_CODES,
} from "@/lib/athlete-houze/customer-sports";
import {
  CANDIDATE_UPGRADE_LOCK_KEY,
  CANDIDATE_UPGRADE_TAGS,
  PRODUCTION_DATABASE_NAME,
  WALL_CLOCK_CREATED_AT,
  planCandidateUpgrade,
  type CandidateMigrationFile,
  type CandidateSchemaSnapshot,
  type UpgradePlan,
} from "./candidate-schema-upgrade";

export const PRODUCTION_PRESERVING_LOCK_KEY = CANDIDATE_UPGRADE_LOCK_KEY;
export const PRODUCTION_PROJECT_ID = "spring-king-25884763";
export const PRODUCTION_BRANCH_ID = "br-wispy-mud-adomcgko";
export const AUTHORIZED_REHEARSAL_BRANCH_ID = "br-old-king-ad7nuvl7";
export const AUTHORIZED_REHEARSAL_ENDPOINT_ID = "ep-divine-truth-adzal9hb";
export const PRODUCTION_ENDPOINT_ID = "ep-rough-shadow-adoal8x9";
export const PRODUCTION_DIRECT_HOST =
  "ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech";
export const PRODUCTION_POOLED_HOST =
  "ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech";
export const EXPECTED_PRODUCTION_USERS = 18;
export const EXPECTED_PRODUCTION_ATHLETES = 17;
export const EXPECTED_PRODUCTION_JOURNAL_ROWS = 39;
export const PRODUCTION_REHEARSAL_ASSERTION = "confirmed_production_derived_rehearsal";
export const PRODUCTION_PRESERVING_AUTHORIZATION =
  "authorized_production_derived_0039_0042";

const REFUSED_ENDPOINTS = [
  "ep-rapid-moon-b8fiiy1m",
  "ep-spring-base-atxgcqmq",
];

export const PRESERVATION_TABLES = [
  "users",
  "athletes",
  "guardians",
  "athlete_user_relationships",
  "consent_records",
  "college_universe_research_saves",
  "college_universe_verification_requests",
  "recruiting_board_sessions",
  "recruiting_messages",
  "athlete_observations",
  "autopilot_actions",
  "athlete_support_check_ins",
  "athlete_support_check_in_requests",
  "athlete_source_connect_intents",
] as const;

export class ProductionUpgradeRefuseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProductionUpgradeRefuseError";
  }
}

export interface ProductionPopulation {
  userCount: number;
  athleteCount: number;
  journalRowCount: number;
  duplicateResearchSaveKeys: number;
  duplicateOpenVerificationKeys: number;
  nullPrimarySport: number;
  nonNullResearchAthleteIds: number;
  nonNullVerificationAthleteIds: number;
  additionalSportRows: number;
  widenedAdditionalSportRows: number;
}

export interface ProductionExpectedPopulation {
  users: number;
  athletes: number;
  journalRows: number;
}

export interface ProductionAccessInput {
  host?: string | null;
  database?: string | null;
  pooled?: boolean;
  projectId?: string | null;
  parentBranchId?: string | null;
  branchId?: string | null;
  mode: "inspect-production" | "rehearsal";
  applyRequested: boolean;
  authorization?: string | null;
  assertion?: string | null;
}

export interface ProductionAccessDecision {
  inspect: boolean;
  apply: boolean;
  reasons: string[];
}

export interface JournalTimestampReport {
  wallClock: boolean;
  newestCreatedAt: number | null;
  drizzleKitWouldApply: readonly string[];
  stampPolicy: "journal-when";
}

export interface PopulatedUpgradeAssessment {
  phase: "apply" | "skip" | "refuse";
  write: boolean;
  plan: UpgradePlan;
  reasons: string[];
  journal: JournalTimestampReport;
}

export interface SchemaStatementExecutor {
  applyStatements(statements: readonly string[]): Promise<void>;
  journalHasHash(hash: string): Promise<boolean>;
  insertJournal(hash: string, createdAt: number): Promise<void>;
}

export interface AppliedUpgrade {
  applied: string[];
  stampedAt: number[];
}

function endpointId(host: string): string {
  const normalized = host.trim().toLowerCase().replace(/-pooler(?=\.)/, "");
  return normalized.split(".")[0] ?? "";
}

function isProductionEndpoint(host: string): boolean {
  return endpointId(host) === PRODUCTION_ENDPOINT_ID;
}

export function decideProductionPreservingAccess(
  input: ProductionAccessInput,
): ProductionAccessDecision {
  const host = input.host?.trim().toLowerCase() ?? "";
  const database = input.database?.trim().toLowerCase() ?? "";
  const reasons: string[] = [];
  const pooled = input.pooled === true || host.includes("-pooler");
  const production = isProductionEndpoint(host);
  const endpoint = endpointId(host);

  if (!host || !database) {
    return {
      inspect: false,
      apply: false,
      reasons: ["REFUSE: database target is not configured"],
    };
  }
  if (database !== PRODUCTION_DATABASE_NAME) {
    reasons.push("REFUSE: database name is not neondb");
  }
  if (REFUSED_ENDPOINTS.includes(endpoint)) {
    reasons.push("REFUSE: target is the P3 QA or archived preview endpoint");
  }

  if (input.mode === "inspect-production") {
    if (!production) reasons.push("REFUSE: production inspection requires the production endpoint");
    if (input.applyRequested) {
      reasons.push("REFUSE: production inspection cannot apply schema changes");
    }
    return {
      inspect: reasons.length === 0,
      apply: false,
      reasons,
    };
  }

  if (production) {
    reasons.push("REFUSE: rehearsal cannot use the live production endpoint");
  }
  if (!host.endsWith(".neon.tech")) {
    reasons.push("REFUSE: rehearsal host is not Neon");
  }
  if (input.projectId?.trim() !== PRODUCTION_PROJECT_ID) {
    reasons.push("REFUSE: rehearsal project is not spring-king-25884763");
  }
  if (input.parentBranchId?.trim() !== PRODUCTION_BRANCH_ID) {
    reasons.push("REFUSE: rehearsal parent is not the production branch");
  }
  const branchId = input.branchId?.trim() ?? "";
  if (branchId === PRODUCTION_BRANCH_ID) {
    reasons.push("REFUSE: rehearsal branch must be a new branch, not production");
  } else if (branchId !== AUTHORIZED_REHEARSAL_BRANCH_ID) {
    reasons.push("REFUSE: rehearsal branch is not br-old-king-ad7nuvl7");
  }
  if (endpoint !== AUTHORIZED_REHEARSAL_ENDPOINT_ID) {
    reasons.push("REFUSE: rehearsal endpoint is not ep-divine-truth-adzal9hb");
  }
  if (input.assertion?.trim() !== PRODUCTION_REHEARSAL_ASSERTION) {
    reasons.push("REFUSE: rehearsal assertion is not confirmed_production_derived_rehearsal");
  }
  const identityOk = reasons.length === 0;
  if (input.applyRequested && pooled) {
    reasons.push("REFUSE: schema changes require the direct Neon host, not the pooler");
  }
  if (
    input.applyRequested &&
    input.authorization?.trim() !== PRODUCTION_PRESERVING_AUTHORIZATION
  ) {
    reasons.push("REFUSE: rehearsal apply authorization is missing");
  }

  return {
    inspect: identityOk,
    apply: input.applyRequested && reasons.length === 0,
    reasons: identityOk && !input.applyRequested ? [] : reasons,
  };
}

export function reportJournalTimestamps(
  snapshot: CandidateSchemaSnapshot,
  files: readonly CandidateMigrationFile[],
): JournalTimestampReport {
  const newestCreatedAt = snapshot.journal.reduce<number | null>(
    (max, row) => (max == null || row.createdAt > max ? row.createdAt : max),
    null,
  );
  return {
    wallClock: snapshot.journal.some((row) => row.createdAt > WALL_CLOCK_CREATED_AT),
    newestCreatedAt,
    drizzleKitWouldApply: files
      .filter((file) => newestCreatedAt == null || newestCreatedAt < file.when)
      .map((file) => file.tag),
    stampPolicy: "journal-when",
  };
}

export function journalStampForFile(file: CandidateMigrationFile): number {
  if (!Number.isFinite(file.when) || file.when <= 0) {
    throw new ProductionUpgradeRefuseError(`REFUSE: ${file.tag} has no journal timestamp`);
  }
  if (file.when > WALL_CLOCK_CREATED_AT) {
    throw new ProductionUpgradeRefuseError(
      `REFUSE: ${file.tag} journal timestamp is a wall clock; refusing Date.now() stamps`,
    );
  }
  return file.when;
}

export function assessPopulatedUpgrade(
  snapshot: CandidateSchemaSnapshot,
  files: readonly CandidateMigrationFile[],
  population: ProductionPopulation,
  expected: ProductionExpectedPopulation = {
    users: EXPECTED_PRODUCTION_USERS,
    athletes: EXPECTED_PRODUCTION_ATHLETES,
    journalRows: EXPECTED_PRODUCTION_JOURNAL_ROWS,
  },
): PopulatedUpgradeAssessment {
  const plan = planCandidateUpgrade(snapshot, files);
  const journal = reportJournalTimestamps(snapshot, files);
  const reasons: string[] = [];

  if (files.some((file) => !CANDIDATE_UPGRADE_TAGS.includes(file.tag))) {
    reasons.push("REFUSE: file set is not exactly 0039–0042");
  }
  if (population.userCount !== expected.users) {
    reasons.push(`REFUSE: expected ${expected.users} users`);
  }
  if (population.athleteCount !== expected.athletes) {
    reasons.push(`REFUSE: expected ${expected.athletes} athletes`);
  }
  if (plan.action === "apply") {
    if (population.duplicateResearchSaveKeys > 0) {
      reasons.push("REFUSE: research saves contain duplicate owner keys");
    }
    if (population.duplicateOpenVerificationKeys > 0) {
      reasons.push("REFUSE: open verification requests contain duplicate owner keys");
    }
    if (population.nonNullResearchAthleteIds > 0 || population.nonNullVerificationAthleteIds > 0) {
      reasons.push("REFUSE: athlete scope is already assigned; refusing a silent reassignment");
    }
    if (population.journalRowCount !== expected.journalRows) {
      reasons.push(`REFUSE: first apply expected ${expected.journalRows} journal rows`);
    }
    if (reasons.length > 0) {
      return { phase: "refuse", write: false, plan, reasons, journal };
    }
    return { phase: "apply", write: true, plan, reasons: [], journal };
  }

  if (plan.action === "skip") {
    if (population.journalRowCount < expected.journalRows) {
      reasons.push("REFUSE: completed schema is missing journal history");
    }
    if (reasons.length > 0) {
      return { phase: "refuse", write: false, plan, reasons, journal };
    }
    return {
      phase: "skip",
      write: false,
      plan,
      reasons: ["candidate schema through 0042 is already present"],
      journal,
    };
  }

  reasons.push(`REFUSE: schema plan is ${plan.action}`);
  for (const reason of plan.reasons) reasons.push(reason);
  return { phase: "refuse", write: false, plan, reasons, journal };
}

export function assertAdditiveStatements(file: CandidateMigrationFile): void {
  for (const statement of file.statements) {
    if (/\b(truncate|delete\s+from|drop\s+table|update\s+\w+\s+set)\b/i.test(statement)) {
      throw new ProductionUpgradeRefuseError(
        `REFUSE: ${file.tag} is not an additive populated upgrade`,
      );
    }
  }
}

export async function applyPopulatedUpgrade(
  assessment: PopulatedUpgradeAssessment,
  files: readonly CandidateMigrationFile[],
  executor: SchemaStatementExecutor,
): Promise<AppliedUpgrade> {
  if (!assessment.write || assessment.phase !== "apply") {
    throw new ProductionUpgradeRefuseError("REFUSE: populated upgrade is not approved to write");
  }
  const applied: string[] = [];
  const stampedAt: number[] = [];
  for (const file of files) {
    const step = assessment.plan.steps.find((item) => item.tag === file.tag);
    if (step?.action !== "apply") continue;
    assertAdditiveStatements(file);
    const createdAt = journalStampForFile(file);
    await executor.applyStatements(file.statements);
    if (!(await executor.journalHasHash(file.hash))) {
      await executor.insertJournal(file.hash, createdAt);
      stampedAt.push(createdAt);
    }
    applied.push(file.tag);
  }
  return { applied, stampedAt };
}

export function hashIdentityList(values: readonly string[]): string {
  return createHash("sha256").update([...values].sort().join("\n")).digest("hex").slice(0, 16);
}

export interface RollbackPopulation {
  nonNullResearchAthleteIds: number;
  nonNullVerificationAthleteIds: number;
  nullPrimarySport: number;
  additionalSportRows: number;
  widenedAdditionalSportRows: number;
}

export function buildDataPreservingRollback(
  population: RollbackPopulation,
): { ok: true; statements: readonly string[] } | { ok: false; reasons: string[] } {
  const reasons: string[] = [];
  if (population.nonNullResearchAthleteIds > 0 || population.nonNullVerificationAthleteIds > 0) {
    reasons.push("REFUSE: rollback would discard athlete scope that was assigned after 0039");
  }
  if (population.nullPrimarySport > 0) {
    reasons.push("REFUSE: 0041 rollback cannot restore NOT NULL while a sport is missing");
  }
  if (population.additionalSportRows > 0) {
    reasons.push("REFUSE: 0040 rollback cannot drop additional sports that were saved");
  }
  if (population.widenedAdditionalSportRows > 0) {
    reasons.push("REFUSE: 0042 rollback cannot restore the five-sport check while wider codes exist");
  }
  if (reasons.length > 0) return { ok: false, reasons };

  const original = ORIGINAL_ADDITIONAL_SPORT_CODES.map((code) => `'${code}'`).join(", ");
  const statements = [
    `DO $$ BEGIN
      IF to_regclass('public.athlete_additional_sports') IS NOT NULL
         AND EXISTS (
           SELECT 1 FROM athlete_additional_sports
           WHERE sport_code NOT IN (${original})
         ) THEN
        RAISE EXCEPTION '0042 rollback refused: widened sport codes exist'
          USING ERRCODE = '55000';
      END IF;
    END $$`,
    `ALTER TABLE IF EXISTS athlete_additional_sports DROP CONSTRAINT IF EXISTS athlete_additional_sports_code_chk`,
    `DO $$ BEGIN
      IF to_regclass('public.athlete_additional_sports') IS NOT NULL THEN
        ALTER TABLE athlete_additional_sports
          ADD CONSTRAINT athlete_additional_sports_code_chk
          CHECK (sport_code IN (${original}));
      END IF;
    END $$`,
    `DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM athletes WHERE primary_sport IS NULL) THEN
        RAISE EXCEPTION '0041 rollback refused: null primary_sport exists'
          USING ERRCODE = '55000';
      END IF;
    END $$`,
    `ALTER TABLE athletes ALTER COLUMN primary_sport SET DEFAULT 'football'`,
    `ALTER TABLE athletes ALTER COLUMN primary_sport SET NOT NULL`,
    `DO $$ BEGIN
      IF to_regclass('public.athlete_additional_sports') IS NOT NULL
         AND EXISTS (SELECT 1 FROM athlete_additional_sports) THEN
        RAISE EXCEPTION '0040 rollback refused: additional sports exist'
          USING ERRCODE = '55000';
      END IF;
      DROP TABLE IF EXISTS athlete_additional_sports;
    END $$`,
    `DO $$ BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'college_universe_research_saves'
          AND column_name = 'athlete_id'
      ) AND EXISTS (
        SELECT 1 FROM college_universe_research_saves WHERE athlete_id IS NOT NULL
      ) THEN
        RAISE EXCEPTION '0039 rollback refused: research athlete scope is assigned'
          USING ERRCODE = '55000';
      END IF;
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'college_universe_verification_requests'
          AND column_name = 'athlete_id'
      ) AND EXISTS (
        SELECT 1 FROM college_universe_verification_requests WHERE athlete_id IS NOT NULL
      ) THEN
        RAISE EXCEPTION '0039 rollback refused: verification athlete scope is assigned'
          USING ERRCODE = '55000';
      END IF;
    END $$`,
    `DROP INDEX IF EXISTS college_universe_research_saves_athlete_inst_uidx`,
    `DROP INDEX IF EXISTS college_universe_research_saves_legacy_owner_inst_uidx`,
    `DROP INDEX IF EXISTS college_universe_research_saves_athlete_idx`,
    `DROP INDEX IF EXISTS college_universe_verification_athlete_open_uidx`,
    `DROP INDEX IF EXISTS college_universe_verification_legacy_open_uidx`,
    `DROP INDEX IF EXISTS college_universe_verification_requests_athlete_idx`,
    `ALTER TABLE college_universe_research_saves DROP CONSTRAINT IF EXISTS college_universe_research_saves_athlete_fk`,
    `ALTER TABLE college_universe_verification_requests DROP CONSTRAINT IF EXISTS college_universe_verification_requests_athlete_fk`,
    `ALTER TABLE college_universe_research_saves DROP COLUMN IF EXISTS athlete_id`,
    `ALTER TABLE college_universe_verification_requests DROP COLUMN IF EXISTS athlete_id`,
    `CREATE UNIQUE INDEX IF NOT EXISTS college_universe_research_saves_owner_inst_uidx
      ON college_universe_research_saves (owner_subject, institution_public_key, list_kind)`,
  ];
  for (const statement of statements) {
    if (/\b(truncate|delete\s+from\s+(?!drizzle\.))/i.test(statement)) {
      throw new ProductionUpgradeRefuseError("REFUSE: rollback touches customer rows");
    }
  }
  return { ok: true, statements };
}
