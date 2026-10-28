/**
 * Identity gate for the isolated P3 QA database.
 *
 * This is the only nonproduction path that may later apply migrations
 * 0039–0042 to a hosted database. It does not weaken the local rehearsal
 * refusal, and it does not open production or the archived football-beta
 * preview project. Calling the decision function does not open a connection.
 */
import { classifyMigrationTarget } from "@/lib/deployment/migration-target";
import {
  WALL_CLOCK_CREATED_AT,
  planCandidateUpgrade,
  type CandidateMigrationFile,
  type CandidateSchemaSnapshot,
  type UpgradePlan,
} from "./candidate-schema-upgrade";

export const P3_QA_PROJECT_ID = "empty-mountain-92760238";
/** Dedicated empty branch verified for this acceptance run. */
export const P3_QA_BRANCH_ID = "br-jolly-king-b85xxdhs";
/** Earlier empty branch. It is not the authorized target. */
export const SUPERSEDED_P3_QA_BRANCH_ID = "br-snowy-mountain-b8n7w79a";
/**
 * Disposable child of the P3 QA branch. Migration 0043 was applied here.
 * This identity is accepted by the browser-test gate only. It does not open
 * the 0039–0042 upgrade applier.
 */
export const P3_QA_CONSENT_BRANCH_ID = "br-winter-moon-b8xptr0l";
export const P3_QA_CONSENT_ENDPOINT_ID = "ep-little-breeze-b8agqznx";
export const P3_QA_DATABASE = "athlete_houze_p3_qa";
/** Neon endpoint for the parent athlete_houze_p3_qa branch. The pooler host reduces to this id. */
export const P3_QA_ENDPOINT_ID = "ep-rapid-moon-b8fiiy1m";
export const P3_QA_EXPECTED_JOURNAL_ROWS = 39;
export const P3_QA_EXPECTED_PRIOR_HEAD = "0038_unified_operating_system";
export const P3_QA_NON_PRODUCTION_ASSERTION = "confirmed_p3_qa_nonproduction";
/**
 * Required only for a future authorized apply. This module never reads it
 * from the environment, and preparation does not set it.
 */
export const P3_QA_UPGRADE_APPLY_AUTHORIZATION = "authorized_p3_qa_0039_0042";

export const ARCHIVED_PREVIEW_PROJECT_ID = "broad-smoke-50912630";
export const ARCHIVED_PREVIEW_DATABASE = "athlete_houze_football_beta_preview";
export const ARCHIVED_PREVIEW_HOST_FAMILY = "ep-spring-base-atxgcqmq";

export interface P3QaDatabaseIdentity {
  projectId?: string | null;
  branchId?: string | null;
}

/**
 * Fail closed before a browser writes. A local disposable database is allowed.
 * Hosted acceptance allows the original P3 QA parent endpoint and the exact
 * disposable consent child. Production, the archived preview, and every other
 * Neon endpoint are refused. Connection strings are never included in the reason.
 */
export function p3QaDatabaseUrlFailure(
  databaseUrl: string | undefined,
  identity?: P3QaDatabaseIdentity,
): string | null {
  const url = databaseUrl?.trim();
  if (!url) return "DATABASE_URL is not set for persistence probes";
  const target = classifyMigrationTarget(url);
  if (!target) return "DATABASE_URL could not be classified";
  if (target.classification === "production") return "DATABASE_URL is production";
  if (target.classification === "local") return null;
  if (target.endpointId === P3_QA_ENDPOINT_ID && target.database === P3_QA_DATABASE) {
    return null;
  }
  if (target.endpointId === P3_QA_CONSENT_ENDPOINT_ID) {
    if (target.database !== P3_QA_DATABASE) {
      return "DATABASE_URL database is not athlete_houze_p3_qa";
    }
    const projectId = identity?.projectId?.trim() ?? "";
    const branchId = identity?.branchId?.trim() ?? "";
    if (projectId !== P3_QA_PROJECT_ID || branchId !== P3_QA_CONSENT_BRANCH_ID) {
      return "DATABASE_URL project or branch does not match empty-mountain-92760238 / br-winter-moon-b8xptr0l";
    }
    return null;
  }
  if (
    target.endpointId === ARCHIVED_PREVIEW_HOST_FAMILY ||
    target.database === ARCHIVED_PREVIEW_DATABASE
  ) {
    return "DATABASE_URL is the archived football-beta preview";
  }
  return "DATABASE_URL is neither a local database nor the verified P3 QA branch";
}

const PRODUCTION_HOST_MARKERS = ["ep-rough-shadow-adoal8x9"];
const PRODUCTION_DATABASE_NAME = "neondb";

export type P3QaTargetClass =
  | "unconfigured"
  | "production"
  | "archived"
  | "p3-qa"
  | "refused";

export interface P3QaAccessInput {
  host?: string | null;
  database?: string | null;
  pooled?: boolean;
  projectId?: string | null;
  branchId?: string | null;
  assertion?: string | null;
  applyRequested: boolean;
  applyAuthorization?: string | null;
}

export interface P3QaAccessDecision {
  classification: P3QaTargetClass;
  inspect: boolean;
  apply: boolean;
  reasons: string[];
}

export interface P3QaObservation {
  databaseName: string;
  userCount: number;
  athleteCount: number;
  snapshot: CandidateSchemaSnapshot;
}

export interface P3QaUpgradeAssessment {
  write: boolean;
  plan: UpgradePlan;
  reasons: string[];
}

function archived(host: string, database: string, projectId: string): boolean {
  return (
    host.includes(ARCHIVED_PREVIEW_HOST_FAMILY) ||
    database === ARCHIVED_PREVIEW_DATABASE ||
    projectId === ARCHIVED_PREVIEW_PROJECT_ID
  );
}

/**
 * Classifies a target before any connection.
 *
 * Inspect requires the exact project, branch, database name, a Neon host,
 * and the P3 non-production assertion. Apply additionally requires the
 * separate authorization and a direct, unpooled host. The endpoint hostname
 * is not invented here; it has to arrive on the connection string.
 */
export function decideP3QaAccess(input: P3QaAccessInput): P3QaAccessDecision {
  const host = input.host?.trim().toLowerCase() ?? "";
  const database = input.database?.trim().toLowerCase() ?? "";
  const projectId = input.projectId?.trim().toLowerCase() ?? "";
  const branchId = input.branchId?.trim().toLowerCase() ?? "";

  if (!host && !database && !projectId && !branchId) {
    return {
      classification: "unconfigured",
      inspect: false,
      apply: false,
      reasons: ["P3 QA connection is not configured; the hosted schema was not read"],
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
      reasons: ["REFUSE: production database is outside the P3 QA upgrade"],
    };
  }

  if (archived(host, database, projectId)) {
    return {
      classification: "archived",
      inspect: false,
      apply: false,
      reasons: ["REFUSE: archived football-beta preview is not the P3 QA database"],
    };
  }

  const reasons: string[] = [];
  const pooled = input.pooled === true || host.includes("-pooler");
  const named =
    database === P3_QA_DATABASE &&
    projectId === P3_QA_PROJECT_ID &&
    branchId === P3_QA_BRANCH_ID;
  const neon = host.endsWith(".neon.tech");
  const attested = input.assertion?.trim() === P3_QA_NON_PRODUCTION_ASSERTION;
  const direct = neon && !pooled;

  if (database !== P3_QA_DATABASE) {
    reasons.push("REFUSE: database name is not athlete_houze_p3_qa");
  }
  if (!neon) {
    reasons.push("REFUSE: P3 QA host is not a Neon host");
  }
  if (branchId === SUPERSEDED_P3_QA_BRANCH_ID) {
    reasons.push("REFUSE: br-snowy-mountain-b8n7w79a is not the authorized QA branch");
  } else if (projectId !== P3_QA_PROJECT_ID || branchId !== P3_QA_BRANCH_ID) {
    reasons.push("REFUSE: Neon project or branch does not match empty-mountain-92760238 / br-jolly-king-b85xxdhs");
  }
  if (!attested) {
    reasons.push(
      "REFUSE: P3 QA inspection requires P3_QA_DATABASE_ASSERTION=confirmed_p3_qa_nonproduction",
    );
  }
  if (input.applyRequested && pooled) {
    reasons.push("REFUSE: P3 QA schema changes require the direct Neon host, not the pooler");
  }

  const inspect = named && neon && attested;
  const authorized =
    inspect &&
    direct &&
    input.applyRequested &&
    input.applyAuthorization?.trim() === P3_QA_UPGRADE_APPLY_AUTHORIZATION;
  if (input.applyRequested && !authorized && !reasons.some((reason) => reason.includes("authorization"))) {
    reasons.push(
      "REFUSE: P3 QA apply stays closed until the separate authorization and a matching direct host",
    );
  }

  return {
    classification: inspect ? "p3-qa" : "refused",
    inspect,
    apply: authorized,
    reasons: inspect && !input.applyRequested ? [] : reasons,
  };
}

/**
 * Decides whether a connected database may receive 0039–0042.
 *
 * The founder report is an empty database at journal row 39 with wall-clock
 * stamps. Any other population, journal length, or planner result refuses
 * the write. A skip or refuse plan does not become an apply.
 */
export function assessP3QaUpgrade(
  observation: P3QaObservation,
  files: readonly CandidateMigrationFile[],
): P3QaUpgradeAssessment {
  const plan = planCandidateUpgrade(observation.snapshot, files);
  const reasons: string[] = [];
  const newest = observation.snapshot.journal.reduce<number | null>(
    (max, row) => (max == null || row.createdAt > max ? row.createdAt : max),
    null,
  );

  if (observation.databaseName.trim().toLowerCase() !== P3_QA_DATABASE) {
    reasons.push("REFUSE: connected database is not athlete_houze_p3_qa");
  }
  if (observation.userCount !== 0) {
    reasons.push("REFUSE: P3 QA was reported with zero users");
  }
  if (observation.athleteCount !== 0) {
    reasons.push("REFUSE: P3 QA was reported with zero athletes");
  }
  if (observation.snapshot.journal.length !== P3_QA_EXPECTED_JOURNAL_ROWS) {
    reasons.push(
      `REFUSE: expected ${P3_QA_EXPECTED_JOURNAL_ROWS} journal rows through ${P3_QA_EXPECTED_PRIOR_HEAD}`,
    );
  }
  if (newest == null || newest <= WALL_CLOCK_CREATED_AT) {
    reasons.push("REFUSE: P3 QA journal was reported with wall-clock timestamps");
  }
  if (plan.action !== "apply") {
    reasons.push(`REFUSE: schema plan is ${plan.action}; 0039–0042 were not applied`);
  }

  return { write: reasons.length === 0, plan, reasons };
}
