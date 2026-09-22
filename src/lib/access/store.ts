import "server-only";

import { and, eq, or } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  accessGrants,
  campusAthleteAuthorizations,
  campusMemberships,
} from "@/db/schema/access";
import {
  resolveEntitlements,
  type AccessGrant,
  type EntitlementKey,
  type ResolvedAccess,
  requireEntitlement,
} from "@/lib/access";

export async function loadAccessGrantsForSubject(
  db: DbExecutor,
  subjects: Array<{ type: AccessGrant["subjectType"]; id: string }>,
): Promise<AccessGrant[]> {
  if (subjects.length === 0) return [];
  const rows = await db
    .select()
    .from(accessGrants)
    .where(
      or(
        ...subjects.map((subject) =>
          and(
            eq(accessGrants.subjectType, subject.type),
            eq(accessGrants.subjectId, subject.id),
          ),
        ),
      ),
    );
  return rows.map((row) => ({
    subjectType: row.subjectType as AccessGrant["subjectType"],
    subjectId: row.subjectId,
    planCode: row.planCode,
    entitlementOverrides: row.entitlementOverrides ?? [],
    status: row.status as AccessGrant["status"],
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    source: row.source as AccessGrant["source"],
  }));
}

export async function resolveUserAccess(
  db: DbExecutor,
  opts: {
    userId: string;
    organizationId?: string | null;
    implicitBeta?: boolean;
  },
): Promise<ResolvedAccess> {
  const subjects: Array<{ type: AccessGrant["subjectType"]; id: string }> = [
    { type: "user", id: opts.userId },
  ];
  if (opts.organizationId) {
    subjects.push({ type: "organization", id: opts.organizationId });
  }
  const grants = await loadAccessGrantsForSubject(db, subjects);
  return resolveEntitlements({
    grants,
    implicitBeta: opts.implicitBeta ?? false,
  });
}

export async function requireUserEntitlement(
  db: DbExecutor,
  opts: {
    userId: string;
    organizationId?: string | null;
    entitlement: EntitlementKey;
    implicitBeta?: boolean;
  },
): Promise<ResolvedAccess> {
  const resolved = await resolveUserAccess(db, opts);
  requireEntitlement(resolved, opts.entitlement);
  return resolved;
}

export async function loadActiveCampusMembership(
  db: DbExecutor,
  opts: { userId: string; organizationId: string },
) {
  const [row] = await db
    .select()
    .from(campusMemberships)
    .where(
      and(
        eq(campusMemberships.userId, opts.userId),
        eq(campusMemberships.organizationId, opts.organizationId),
        eq(campusMemberships.status, "active"),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function loadCampusAuthorizationsForUser(
  db: DbExecutor,
  opts: { userId: string; organizationId: string },
) {
  return db
    .select()
    .from(campusAthleteAuthorizations)
    .where(
      and(
        eq(campusAthleteAuthorizations.userId, opts.userId),
        eq(campusAthleteAuthorizations.organizationId, opts.organizationId),
        eq(campusAthleteAuthorizations.status, "active"),
      ),
    );
}
