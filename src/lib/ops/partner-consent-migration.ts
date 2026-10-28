/**
 * Inspection plan for migration 0043. This module never opens a database
 * and never applies SQL. Execution stays behind a separate authorization.
 * 0043 is intentionally absent from the 0039–0042 candidate upgrade list.
 */

export const PARTNER_CONSENT_MIGRATION_TAG = "0043_partner_consent_grants" as const;

export const PARTNER_CONSENT_PREREQUISITES = [
  "0039_research_saves_athlete_scope",
  "0040_athlete_additional_sports",
  "0041_primary_sport_explicit",
  "0042_additional_sport_catalog",
] as const;

/** Transaction-scoped advisory lock for a future authorized apply only. */
export const PARTNER_CONSENT_ADVISORY_LOCK_KEY = 8390043 as const;

const PRODUCTION_HOST_MARKERS = ["ep-rough-shadow-adoal8x9"];
const PRODUCTION_DATABASE_NAME = "neondb";

const REQUIRED_COLUMNS = [
  "id",
  "athlete_id",
  "source_app",
  "version",
  "status",
  "evidence_categories",
  "purpose",
  "expires_at",
  "historical_backfill",
  "consented_at",
  "revoked_at",
  "created_by_user_id",
  "created_at",
] as const;

const REQUIRED_CONSTRAINTS = [
  "partner_consent_grants_status_check",
  "partner_consent_grants_version_check",
  "partner_consent_grants_athlete_fk",
  "partner_consent_grants_user_fk",
] as const;

const REQUIRED_INDEXES = [
  "partner_consent_grants_athlete_source_version_uidx",
  "partner_consent_grants_one_active_uidx",
  "partner_consent_grants_current_idx",
] as const;

export type PartnerConsentSchemaState = "absent" | "partial" | "complete" | "refused";

export interface PartnerConsentMigrationSnapshot {
  host?: string | null;
  database?: string | null;
  relationExists: boolean;
  columns: readonly string[];
  constraints: readonly string[];
  indexes: readonly string[];
  journalTags: readonly string[];
  journalHasWallClock: boolean;
  /** Null when the table is absent. Any positive count blocks rollback. */
  grantRowCount: number | null;
}

export interface PartnerConsentInspection {
  tag: typeof PARTNER_CONSENT_MIGRATION_TAG;
  action: "inspect_only";
  schema: PartnerConsentSchemaState;
  apply: false;
  execution: "authorization_required";
  changesData: false;
  prerequisitesMet: boolean;
  rollbackAllowed: boolean;
  advisoryLockKey: typeof PARTNER_CONSENT_ADVISORY_LOCK_KEY;
  reasons: string[];
}

function hasEvery(present: readonly string[], required: readonly string[]): boolean {
  const set = new Set(present);
  return required.every((item) => set.has(item));
}

function hasAny(present: readonly string[], required: readonly string[]): boolean {
  const set = new Set(present);
  return required.some((item) => set.has(item));
}

export function partnerConsentTargetIsProduction(host?: string | null, database?: string | null): boolean {
  const normalizedHost = host?.trim().toLowerCase() ?? "";
  const normalizedDatabase = database?.trim().toLowerCase() ?? "";
  return (
    PRODUCTION_HOST_MARKERS.some((marker) => normalizedHost.includes(marker)) ||
    normalizedDatabase === PRODUCTION_DATABASE_NAME
  );
}

export function inspectPartnerConsentMigration(
  snapshot: PartnerConsentMigrationSnapshot,
): PartnerConsentInspection {
  const base = {
    tag: PARTNER_CONSENT_MIGRATION_TAG,
    action: "inspect_only" as const,
    apply: false as const,
    execution: "authorization_required" as const,
    changesData: false as const,
    advisoryLockKey: PARTNER_CONSENT_ADVISORY_LOCK_KEY,
  };
  if (partnerConsentTargetIsProduction(snapshot.host, snapshot.database)) {
    return {
      ...base,
      schema: "refused",
      prerequisitesMet: false,
      rollbackAllowed: false,
      reasons: ["REFUSE: production database is outside consent migration inspection"],
    };
  }

  const prerequisitesMet = PARTNER_CONSENT_PREREQUISITES.every((tag) => snapshot.journalTags.includes(tag));
  const reasons: string[] = [];
  if (!prerequisitesMet) reasons.push("REFUSE: 0039–0042 must be present before 0043");
  if (snapshot.journalHasWallClock) {
    reasons.push(
      "Journal wall-clock stamps do not skip 0043 and are not rewritten. Apply only through the guarded executor after authorization.",
    );
  } else {
    reasons.push("Inspection does not modify journal history.");
  }

  const columnsOk = hasEvery(snapshot.columns, REQUIRED_COLUMNS);
  const constraintsOk = hasEvery(snapshot.constraints, REQUIRED_CONSTRAINTS);
  const indexesOk = hasEvery(snapshot.indexes, REQUIRED_INDEXES);
  const anyObject =
    snapshot.relationExists ||
    hasAny(snapshot.columns, REQUIRED_COLUMNS) ||
    hasAny(snapshot.constraints, REQUIRED_CONSTRAINTS) ||
    hasAny(snapshot.indexes, REQUIRED_INDEXES);

  let schema: PartnerConsentSchemaState = "absent";
  if (snapshot.relationExists && columnsOk && constraintsOk && indexesOk) schema = "complete";
  else if (anyObject) schema = "partial";

  const rollbackAllowed = snapshot.grantRowCount === 0 || (schema === "absent" && snapshot.grantRowCount == null);
  if (!rollbackAllowed) {
    reasons.push("Rollback is refused while any consent row exists, including revoked grants.");
  }
  reasons.push("Execution remains blocked until a separate authorization.");

  return {
    ...base,
    schema,
    prerequisitesMet,
    rollbackAllowed,
    reasons,
  };
}

/** Exact steps for a future disposable database. Nothing here connects or applies SQL. */
export function disposableConsentMigrationPlan(): readonly string[] {
  return [
    "Create a disposable Postgres on localhost. Do not use a Neon host, Production, or the hosted P3 QA branch.",
    "Apply the journal through 0042. Leave 0043 unapplied.",
    "Run inspectPartnerConsentMigration and expect schema absent, apply false, and changesData false.",
    "After a separate authorization, apply 0043_partner_consent_grants.sql inside advisory lock 8390043.",
    "Inspect again and expect schema complete, including both foreign keys, both check constraints, and the one-active unique index.",
    "Repeat the inspection and confirm it still reports changesData false.",
    "Do not run the 0043 rollback if any grant row exists.",
  ];
}
