import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import type { AthleteRelationshipType } from "@/db/schema";
import { athletePassports, passportShareLinks } from "@/db/schema";
import { getOwnershipStore } from "@/lib/auth";
import {
  requireAthleteReadAccess,
  requireAthleteWriteAccess,
  type AthleteAccessContext,
} from "@/lib/auth/athlete-authorization";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import type { ReviewerRole } from "@/lib/reviews/types";
import type { PassportActor } from "./types";

/**
 * Authorization for Athlete Passport writes.
 *
 * Every mutation resolves the target row server-side, then requires the
 * signed-in caller to hold real access to that row's athlete. Neither the
 * passport id nor the share-link id arriving from the client is treated as
 * proof of ownership, and no allowlist of athlete ids is consulted.
 */

/** Authoring the passport is a passport-configuration write. */
export const PASSPORT_WRITE_RESOURCE = "passport_config";

/**
 * Review authority reads the share-safe projection. Guardians, coaches,
 * trainers, and operators hold it; the athlete does too, which is why
 * self-review is excluded separately below.
 */
export const PASSPORT_REVIEW_RESOURCE = "share_safe_passport";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Reject malformed ids before any UUID-typed query, so a Postgres cast
 * failure cannot surface as an uncontrolled error on a private path.
 */
function requireEntityId(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (!UUID_RE.test(trimmed)) throw new OwnershipAuthorizationError();
  return trimmed;
}

function requireResolvedAthleteId(athleteId: string | null | undefined): string {
  const id = athleteId?.trim() ?? "";
  if (!isOwnedAthleteUuid(id)) throw new OwnershipAuthorizationError();
  return id;
}

const REVIEWER_ROLES: Record<AthleteRelationshipType, ReviewerRole> = {
  athlete_self: "athlete",
  guardian: "parent",
  coach: "coach",
  trainer: "coach",
  authorized_operator: "operator",
};

export function passportActorFromAccess(
  access: AthleteAccessContext,
  athleteId: string,
): PassportActor {
  const relationshipType = access.relationship.relationshipType;
  return {
    userId: access.user.id,
    athleteId,
    label: access.user.fullName?.trim() || access.user.email,
    role: REVIEWER_ROLES[relationshipType],
    relationshipType,
  };
}

export async function requirePassportWriteAccess(
  athleteId: string,
): Promise<AthleteAccessContext> {
  return requireAthleteWriteAccess(
    getOwnershipStore(),
    requireResolvedAthleteId(athleteId),
    PASSPORT_WRITE_RESOURCE,
  );
}

/**
 * Review authority is deliberately distinct from the athlete: an athlete
 * cannot approve or reject their own passport. This widens no relationship
 * ceiling — it only excludes self-review.
 */
export async function requirePassportReviewerAccess(
  athleteId: string,
): Promise<AthleteAccessContext> {
  const access = await requireAthleteReadAccess(
    getOwnershipStore(),
    requireResolvedAthleteId(athleteId),
    PASSPORT_REVIEW_RESOURCE,
  );
  if (access.relationship.relationshipType === "athlete_self") {
    throw new OwnershipAuthorizationError();
  }
  return access;
}

type PassportRecord = typeof athletePassports.$inferSelect;
type ShareLinkRecord = typeof passportShareLinks.$inferSelect;

async function loadPassport(passportId: string): Promise<PassportRecord> {
  const [row] = await db
    .select()
    .from(athletePassports)
    .where(eq(athletePassports.id, requireEntityId(passportId)))
    .limit(1);
  // A missing row and an unauthorized row are indistinguishable to the caller.
  if (!row) throw new OwnershipAuthorizationError();
  return row;
}

export async function authorizePassportWrite(passportId: string): Promise<{
  passport: PassportRecord;
  access: AthleteAccessContext;
  actor: PassportActor;
}> {
  const passport = await loadPassport(passportId);
  const access = await requirePassportWriteAccess(passport.athleteId);
  return {
    passport,
    access,
    actor: passportActorFromAccess(access, passport.athleteId),
  };
}

/**
 * A passport id submitted alongside an athlete id must belong to that athlete,
 * or proof cards and reports would attach to another athlete's passport.
 */
export async function requirePassportForAthlete(
  passportId: string,
  athleteId: string,
): Promise<PassportRecord> {
  const passport = await loadPassport(passportId);
  if (passport.athleteId !== athleteId) {
    throw new OwnershipAuthorizationError();
  }
  return passport;
}

export async function authorizePassportReview(passportId: string): Promise<{
  passport: PassportRecord;
  access: AthleteAccessContext;
  actor: PassportActor;
}> {
  const passport = await loadPassport(passportId);
  const access = await requirePassportReviewerAccess(passport.athleteId);
  return {
    passport,
    access,
    actor: passportActorFromAccess(access, passport.athleteId),
  };
}

export async function authorizeShareLinkWrite(shareLinkId: string): Promise<{
  shareLink: ShareLinkRecord;
  access: AthleteAccessContext;
  actor: PassportActor;
}> {
  const [shareLink] = await db
    .select()
    .from(passportShareLinks)
    .where(eq(passportShareLinks.id, requireEntityId(shareLinkId)))
    .limit(1);
  if (!shareLink) throw new OwnershipAuthorizationError();
  const access = await requirePassportWriteAccess(shareLink.athleteId);
  return {
    shareLink,
    access,
    actor: passportActorFromAccess(access, shareLink.athleteId),
  };
}
