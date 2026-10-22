import "server-only";

import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { canReadAthleteResource } from "@/lib/auth/athlete-authorization";
import {
  AuthenticationRequiredError,
  AuthRuntimeError,
  requireAuthenticatedIdentity,
} from "@/lib/auth/identity";
import { authorizeRecruitingBoardSession } from "@/lib/auth/authorize-board-session";
import {
  AccountDisabledError,
  InternalUserProvisioningError,
  OwnershipAuthorizationError,
  assertNotDemoAthleteOwnership,
  requireCurrentInternalUser,
} from "@/lib/auth/internal-user";
import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import { getOwnershipStore } from "@/lib/auth/ownership-store";
import {
  __shouldUseNeonServerlessForTests,
  getWorkerNeonSql,
} from "@/db/client";
import type { PermissionScopeBundle } from "@/lib/auth/ownership-types";
import { parseStoredCount } from "./client-eligibility-pathway";
import { mergeMissingPublicLinkProof } from "./proof-readiness";
import {
  InvalidRecruitingSessionIdError,
  isRecruitingSessionIdFormat,
} from "./session-id";
import {
  coldTargetRowToRecruitingTarget,
  loadOwnedBoardColdSummary,
  OWNED_BOARD_COLD_BEST25_LIMIT,
  type OwnedBoardColdSummary,
} from "./load-owned-board-cold-summary";
import { gateOwnedBoardColdClient } from "./gate-owned-board-cold-client";
import { resolveOwnedBoardReadiness } from "./owned-board-readiness";
import type { ClientRecruitingPackage } from "./types";

/**
 * Documented Workers Neon HTTP budget for the cold first-paint GET:
 * - Workers: 1 combined auth+session+Best25 query (≤3 hard cap).
 * - Memory/test fallback: ownership lookups + board-only reads (no engine).
 */
export const OWNED_BOARD_COLD_MAX_NEON_CALLS = 3;

function isAuthRuntimeOrProvisioning(error: unknown): boolean {
  return (
    error instanceof AuthRuntimeError ||
    error instanceof InternalUserProvisioningError ||
    (error instanceof Error &&
      (error.name === "AuthRuntimeError" ||
        error.name === "InternalUserProvisioningError"))
  );
}

export type OwnedBoardFirstPaintColdSafe = {
  access: { userId: string; athleteId: string };
  summary: OwnedBoardColdSummary;
  client: ClientRecruitingPackage;
  building: boolean;
};

function asScope(value: unknown): PermissionScopeBundle {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as { read?: unknown; write?: unknown };
    return {
      read: Array.isArray(record.read)
        ? record.read.filter((v): v is string => typeof v === "string")
        : [],
      write: Array.isArray(record.write)
        ? record.write.filter((v): v is string => typeof v === "string")
        : [],
    };
  }
  return { read: [], write: [] };
}

/**
 * Fail-closed owned-session read for cold first paint.
 * Successful and denied paths perform zero audit / ownership writes.
 */
async function requireOwnedSessionReadNoWrite(
  sessionId: string,
): Promise<{ userId: string; athleteId: string }> {
  if (!isRecruitingSessionIdFormat(sessionId)) {
    throw new InvalidRecruitingSessionIdError();
  }

  const store = getOwnershipStore();
  const user = await requireCurrentInternalUser(store);
  const linked = await store.findRecruitingSessionAthleteId(sessionId.trim());
  if (!linked) {
    throw new OwnershipAuthorizationError();
  }

  let athleteId = linked;
  if (!isOwnedAthleteUuid(linked)) {
    const claim = await store.findClaimedBySessionId(sessionId.trim());
    if (!claim?.athleteId || !isOwnedAthleteUuid(claim.athleteId)) {
      throw new OwnershipAuthorizationError();
    }
    athleteId = claim.athleteId;
  }

  if (athleteId === DEMO_ATHLETE_ID) {
    throw new OwnershipAuthorizationError();
  }

  try {
    assertNotDemoAthleteOwnership(athleteId);
  } catch {
    throw new OwnershipAuthorizationError();
  }

  const rel = await store.findActiveRelationship(user.id, athleteId);
  if (!canReadAthleteResource(rel, "recruiting_board")) {
    throw new OwnershipAuthorizationError();
  }

  return { userId: user.id, athleteId };
}

type CombinedColdRow = {
  userId: string;
  accountStatus: string;
  athleteId: string;
  relationshipType: string;
  permissionScope: unknown;
  relationshipStatus: string;
  sessionStatus: string;
  sourceType: string | null;
  enginePublicError: string | null;
  errorPublic: string | null;
  outputCountsJson: unknown;
  stage: string | null;
  filmLinkOptional: string | null;
  profileLinkOptional: string | null;
  eligibilityNote: string | null;
  verifiedRecommendationCount: number | null;
  withheldCount: number | null;
  pathwayBest25Count: number | null;
  pathwayAdditionalCount: number | null;
  targets: unknown;
};

/**
 * Single Neon HTTP round-trip: clerk subject → ownership + slim session +
 * bounded Best 25 JSON. Used on Workers only.
 */
async function loadColdBundleOnNeon(
  subject: string,
  sessionId: string,
): Promise<CombinedColdRow | null> {
  const sql = getWorkerNeonSql();
  const rows = (await sql`
    select
      u.id as user_id,
      u.account_status,
      coalesce(c.athlete_id::text, s.athlete_id) as athlete_id,
      r.relationship_type,
      r.permission_scope,
      r.status as relationship_status,
      s.status as session_status,
      s.source_type,
      s.engine_public_error,
      s.error_public,
      s.output_counts_json,
      s.package_summary_json->>'stage' as stage,
      s.package_summary_json->'pathwaySummary'->>'eligibilityNote' as eligibility_note,
      s.package_summary_json->'pathwaySummary'->>'verifiedRecommendationCount' as verified_recommendation_count,
      s.package_summary_json->'pathwaySummary'->>'withheldCount' as withheld_count,
      s.package_summary_json->'pathwaySummary'->>'best25Count' as pathway_best25_count,
      s.package_summary_json->'pathwaySummary'->>'additional75Count' as pathway_additional_count,
      s.intake_snapshot_json->>'filmLinkOptional' as film_link_optional,
      s.intake_snapshot_json->>'profileLinkOptional' as profile_link_optional,
      (
        select coalesce(json_agg(t), '[]'::json)
        from (
          select
            tgt.id,
            tgt.rank,
            tgt.organization_name,
            tgt.level,
            tgt.source_url,
            tgt.fit_reason,
            tgt.warning_flags_json,
            tgt.status,
            tgt.raw_safe_json
          from recruiting_board_targets tgt
          where tgt.session_id = s.id
            and tgt.board_type = 'best_25'
          order by tgt.rank asc
          limit ${OWNED_BOARD_COLD_BEST25_LIMIT}
        ) t
      ) as targets
    from users u
    inner join recruiting_board_sessions s
      on s.id = ${sessionId}::uuid
    left join anonymous_athlete_claims c
      on c.recruiting_session_id = s.id
     and c.status = 'claimed'
    left join athlete_user_relationships r
      on r.user_id = u.id
     and r.athlete_id = coalesce(
       c.athlete_id,
       case
         when s.athlete_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
         then s.athlete_id::uuid
         else null
       end
     )
     and r.status = 'active'
    where u.clerk_subject = ${subject}
    limit 1
  `) as Array<Record<string, unknown>>;

  const row = rows[0];
  if (!row?.user_id) return null;

  return {
    userId: String(row.user_id),
    accountStatus: String(row.account_status ?? "active"),
    athleteId: row.athlete_id == null ? "" : String(row.athlete_id),
    relationshipType: String(row.relationship_type ?? ""),
    permissionScope: row.permission_scope,
    relationshipStatus: String(row.relationship_status ?? ""),
    sessionStatus: String(row.session_status ?? "pending"),
    sourceType: row.source_type == null ? null : String(row.source_type),
    enginePublicError:
      row.engine_public_error == null ? null : String(row.engine_public_error),
    errorPublic: row.error_public == null ? null : String(row.error_public),
    outputCountsJson: row.output_counts_json,
    stage: row.stage == null ? null : String(row.stage),
    filmLinkOptional:
      row.film_link_optional == null ? null : String(row.film_link_optional),
    profileLinkOptional:
      row.profile_link_optional == null ? null : String(row.profile_link_optional),
    eligibilityNote: row.eligibility_note == null ? null : String(row.eligibility_note),
    verifiedRecommendationCount: parseStoredCount(row.verified_recommendation_count),
    withheldCount: parseStoredCount(row.withheld_count),
    pathwayBest25Count: parseStoredCount(row.pathway_best25_count),
    pathwayAdditionalCount: parseStoredCount(row.pathway_additional_count),
    targets: row.targets,
  };
}

function summaryFromCombined(row: CombinedColdRow, sessionId: string): OwnedBoardColdSummary {
  const targetRows = Array.isArray(row.targets) ? row.targets : [];
  const mappedRows = targetRows.map((raw) => {
    const t = raw as Record<string, unknown>;
    return {
      id: String(t.id),
      rank: Number(t.rank),
      organizationName: String(t.organization_name ?? ""),
      level: String(t.level ?? ""),
      sourceUrl: String(t.source_url ?? ""),
      fitReason: String(t.fit_reason ?? ""),
      warningFlagsJson: t.warning_flags_json,
      status: String(t.status ?? "new"),
      rawSafeJson: t.raw_safe_json,
    };
  });
  const best25Targets = mappedRows.map(coldTargetRowToRecruitingTarget);
  const targetStatuses: OwnedBoardColdSummary["targetStatuses"] = {};
  const updatedAt = new Date(0).toISOString();
  for (const mapped of mappedRows) {
    const status =
      mapped.status === "verified"
        ? "source_verified"
        : mapped.status === "new" ||
            mapped.status === "needs_review" ||
            mapped.status === "source_verified" ||
            mapped.status === "draft_ready" ||
            mapped.status === "contacted_manually" ||
            mapped.status === "follow_up_needed" ||
            mapped.status === "replied" ||
            mapped.status === "not_a_fit" ||
            mapped.status === "do_not_use"
          ? mapped.status
          : "new";
    targetStatuses[mapped.id] = {
      targetId: mapped.id,
      status,
      updatedAt,
    };
  }
  const counts =
    row.outputCountsJson && typeof row.outputCountsJson === "object"
      ? (row.outputCountsJson as { drafts?: number })
      : {};

  return {
    sessionId,
    status:
      row.sessionStatus === "pending" ||
      row.sessionStatus === "running" ||
      row.sessionStatus === "completed" ||
      row.sessionStatus === "failed"
        ? row.sessionStatus
        : "pending",
    stage: (row.stage as OwnedBoardColdSummary["stage"]) || "queued",
    isDevDemo: row.sourceType === "dev_seed",
    publicError: row.enginePublicError ?? row.errorPublic,
    draftCount: typeof counts.drafts === "number" ? counts.drafts : 0,
    best25Targets,
    missingProof: mergeMissingPublicLinkProof({
      stored: [],
      intake: {
        filmLinkOptional: row.filmLinkOptional,
        profileLinkOptional: row.profileLinkOptional,
      },
      athleteId: row.athleteId,
    }),
    targetStatuses,
    eligibilityNote: row.eligibilityNote,
    verifiedRecommendationCount: row.verifiedRecommendationCount,
    withheldCount: row.withheldCount,
    pathwayBest25Count: row.pathwayBest25Count,
    pathwayAdditionalCount: row.pathwayAdditionalCount,
  };
}

/**
 * Workers-safe owned board first-paint reader for cold isolates.
 *
 * Guarantees:
 * - Zero engine imports / synchronization
 * - Zero writes (including deny-path audit)
 * - ≤25 persisted Best 25 targets in stored order
 * - Building sessions return honest `state: "building"` without mutation
 * - ≤3 Neon HTTP round-trips on the Workers path
 */
export async function getOwnedBoardFirstPaintColdSafe(
  sessionId: string,
  request?: Request,
): Promise<OwnedBoardFirstPaintColdSafe | null> {
  const normalized = sessionId?.trim() ?? "";
  if (!isRecruitingSessionIdFormat(normalized)) {
    throw new InvalidRecruitingSessionIdError();
  }

  // Workers: one combined Neon round-trip for auth + board projection.
  if (__shouldUseNeonServerlessForTests()) {
    try {
      const identity = await requireAuthenticatedIdentity();
      const combined = await loadColdBundleOnNeon(identity.subject, normalized);
      if (!combined) {
        throw new OwnershipAuthorizationError();
      }
      if (combined.accountStatus === "disabled") {
        throw new AccountDisabledError();
      }
      if (
        !combined.athleteId ||
        combined.athleteId === DEMO_ATHLETE_ID ||
        combined.relationshipStatus !== "active"
      ) {
        throw new OwnershipAuthorizationError();
      }
      try {
        assertNotDemoAthleteOwnership(combined.athleteId);
      } catch {
        throw new OwnershipAuthorizationError();
      }

      const scope = asScope(combined.permissionScope);
      if (
        combined.relationshipStatus !== "active" ||
        !scope.read.includes("recruiting_board")
      ) {
        throw new OwnershipAuthorizationError();
      }

      const summary = summaryFromCombined(combined, normalized);
      const readiness = resolveOwnedBoardReadiness({
        status: summary.status,
        best25Count: summary.best25Targets.length,
      });
      const client = gateOwnedBoardColdClient({
        ...summary,
        athleteId: combined.athleteId,
      });
      return {
        access: { userId: combined.userId, athleteId: combined.athleteId },
        summary,
        client,
        building: readiness.building,
      };
    } catch (error) {
      if (error instanceof AccountDisabledError) throw error;
      if (error instanceof InvalidRecruitingSessionIdError) throw error;
      if (isAuthRuntimeOrProvisioning(error)) throw error;
      if (request) {
        return loadClaimAuthorizedFirstPaint(normalized, request);
      }
      throw error;
    }
  }

  try {
    // Node / Vitest: ownership store + board-only projection (no engine, no writes).
    const access = await requireOwnedSessionReadNoWrite(normalized);
    const summary = await loadOwnedBoardColdSummary(normalized);
    if (!summary) return null;

    const readiness = resolveOwnedBoardReadiness({
      status: summary.status,
      best25Count: summary.best25Targets.length,
    });
    const client = gateOwnedBoardColdClient({
      ...summary,
      athleteId: access.athleteId,
    });

    return { access, summary, client, building: readiness.building };
  } catch (error) {
    if (isAuthRuntimeOrProvisioning(error)) {
      throw error;
    }
    if (
      error instanceof AuthenticationRequiredError ||
      error instanceof AccountDisabledError ||
      error instanceof InvalidRecruitingSessionIdError ||
      (error instanceof Error &&
        (error.name === "AuthenticationRequiredError" ||
          error.name === "AccountDisabledError" ||
          error.name === "InvalidRecruitingSessionIdError"))
    ) {
      if (
        request &&
        (error instanceof AuthenticationRequiredError ||
          (error instanceof Error && error.name === "AuthenticationRequiredError"))
      ) {
        return loadClaimAuthorizedFirstPaint(normalized, request);
      }
      throw error;
    }
    if (request) {
      return loadClaimAuthorizedFirstPaint(normalized, request);
    }
    throw error;
  }
}

async function loadClaimAuthorizedFirstPaint(
  sessionId: string,
  request: Request,
): Promise<OwnedBoardFirstPaintColdSafe | null> {
  const access = await authorizeRecruitingBoardSession(sessionId, "read", request);
  const summary = await loadOwnedBoardColdSummary(sessionId);
  if (!summary) return null;
  const readiness = resolveOwnedBoardReadiness({
    status: summary.status,
    best25Count: summary.best25Targets.length,
  });
  const client = gateOwnedBoardColdClient({
    ...summary,
    athleteId: access.athleteId,
  });
  return {
    access: { userId: access.userId, athleteId: access.athleteId },
    summary,
    client,
    building: readiness.building,
  };
}
