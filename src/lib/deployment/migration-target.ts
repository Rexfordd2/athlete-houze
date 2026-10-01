/**
 * Preflight classification for schema-migration targets.
 *
 * Two hazards this guards against, both observed on 2026-09-23:
 *
 * 1. `drizzle.config.ts` loads `.env.local`, whose DATABASE_URL is the
 *    production *pooled* host. A bare `npm run db:migrate` therefore targets
 *    production through the pooler unless the operator overrides the variable.
 * 2. Production's `drizzle.__drizzle_migrations` was stamped by the
 *    `scripts/prod-backup-and-migrate-*.ts` scripts, so its hashes do not all
 *    correspond to what drizzle-kit computes from the files on disk. Letting
 *    drizzle-kit run would re-execute already-applied migrations.
 *
 * Hostnames are non-secret fingerprints; connection strings are never logged.
 */
import { createHash } from "node:crypto";
import {
  PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  databaseHostFingerprint,
} from "./preview-environment";

/** Operator must set this to run drizzle-kit against a production host. */
export const PRODUCTION_MIGRATION_CONFIRMATION =
  "confirmed_production_schema_migration";

export type MigrationTargetClass = "production" | "preview" | "local" | "unknown";

export interface MigrationTarget {
  host: string;
  database: string;
  /** Neon endpoint id with the `-pooler` suffix removed, when derivable. */
  endpointId: string | null;
  pooled: boolean;
  classification: MigrationTargetClass;
  /** Short, non-reversible host fingerprint safe to print in logs. */
  hostFingerprint: string;
}

export interface MigrationGuardDecision {
  allowed: boolean;
  target: MigrationTarget | null;
  reasons: string[];
}

/**
 * Neon pooled hosts look like `ep-name-1234-pooler.<region>.aws.neon.tech`.
 * The direct host is the same endpoint without `-pooler`, so both forms
 * reduce to one endpoint id for classification.
 */
export function neonEndpointId(host: string): string | null {
  const match = /^(ep-[a-z0-9-]+?)(-pooler)?\./i.exec(host.trim().toLowerCase());
  return match ? match[1] : null;
}

export function isPooledHost(host: string): boolean {
  return /-pooler\./i.test(host.trim().toLowerCase());
}

export function classifyMigrationTarget(
  databaseUrl: string,
  productionHostFingerprint: string = PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
): MigrationTarget | null {
  const host = databaseHostFingerprint(databaseUrl);
  if (!host) return null;

  let database = "";
  try {
    const parsed = new URL(databaseUrl.replace(/^postgresql:/i, "http:"));
    database = (parsed.pathname || "").replace(/^\//, "").split("/")[0] ?? "";
  } catch {
    return null;
  }

  const endpointId = neonEndpointId(host);
  const productionEndpoint = neonEndpointId(productionHostFingerprint);

  let classification: MigrationTargetClass = "unknown";
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
    classification = "local";
  } else if (
    productionEndpoint &&
    endpointId &&
    endpointId === productionEndpoint
  ) {
    // Matches production whether the URL is the pooled or the direct host.
    classification = "production";
  } else if (host.includes("neon.tech")) {
    classification = "preview";
  }

  return {
    host,
    database,
    endpointId,
    pooled: isPooledHost(host),
    classification,
    hostFingerprint: createHash("sha256").update(host).digest("hex").slice(0, 12),
  };
}

/**
 * Decides whether `drizzle-kit migrate` may run against the given URL.
 *
 * Production is refused outright unless the operator opts in, because the
 * established production path is a reviewed `prod-backup-and-migrate-*.ts`
 * script that takes a restore point first.
 */
export function evaluateMigrationTarget(env: {
  databaseUrl: string | undefined;
  confirmation?: string;
  productionHostFingerprint?: string;
}): MigrationGuardDecision {
  const reasons: string[] = [];
  const url = env.databaseUrl?.trim();

  if (!url) {
    return {
      allowed: false,
      target: null,
      reasons: ["DATABASE_URL is not set"],
    };
  }

  const target = classifyMigrationTarget(
    url,
    env.productionHostFingerprint?.trim() ||
      PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  );

  if (!target) {
    return {
      allowed: false,
      target: null,
      reasons: ["DATABASE_URL could not be parsed"],
    };
  }

  if (target.pooled) {
    reasons.push(
      "target is a pooled host; schema migrations require the direct/unpooled endpoint",
    );
  }

  if (target.classification === "production") {
    const confirmed = env.confirmation?.trim() === PRODUCTION_MIGRATION_CONFIRMATION;
    if (!confirmed) {
      reasons.push(
        "target is classified production; use scripts/prod-backup-and-migrate-*.ts, " +
          `or set PRODUCTION_MIGRATION_CONFIRMATION=${PRODUCTION_MIGRATION_CONFIRMATION} to override`,
      );
    }
  }

  return { allowed: reasons.length === 0, target, reasons };
}

/** Renders a decision without ever exposing credentials. */
export function formatMigrationTarget(target: MigrationTarget): string[] {
  return [
    `host: ${target.host}`,
    `database: ${target.database || "(none)"}`,
    `endpoint: ${target.endpointId ?? "(not a Neon endpoint)"}`,
    `pooled: ${target.pooled ? "YES" : "no"}`,
    `classification: ${target.classification}`,
    `host fingerprint: ${target.hostFingerprint}`,
  ];
}
