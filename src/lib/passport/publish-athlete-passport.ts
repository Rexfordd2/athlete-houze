import { and, eq, isNull, or } from "drizzle-orm";
import type { DbClient, DbExecutor } from "@/db/client";
import { athletePassports, passportProofCards } from "@/db/schema";
import { createReviewEvent } from "@/lib/reviews/create-review-event";
import { approveEntity, rejectEntity, submitForReview } from "@/lib/reviews/review-entity";
import type { Reviewer } from "@/lib/reviews/types";
import { DEFAULT_DEMO_REVIEWER } from "@/lib/reviews/types";
import { buildPassportContext } from "./build-passport-context";
import { computePassportReadiness } from "./compute-passport-readiness";
import {
  assertPassportMutationAllowed,
  reviewerFromActor,
} from "./passport-mutation-guard";
import {
  evaluatePublicationEligibility,
  PassportPublicationEligibilityError,
} from "./publication-eligibility";
import type { PassportActor, PublishPassportResult } from "./types";

export interface PublishAthletePassportInput {
  athleteId: string;
  passportId: string;
  reviewer?: Reviewer;
  actor?: PassportActor;
  expectedUpdatedAt?: Date | string | null;
  /**
   * Ignored. Publication always uses the server threshold of 60.
   * Kept so older callers cannot grant access by sending a lower number.
   */
  readinessThreshold?: number;
}

export async function submitPassportForReview(
  db: DbExecutor,
  input: {
    passportId: string;
    athleteId: string;
    reason?: string;
    actor?: PassportActor;
  },
) {
  await db
    .update(athletePassports)
    .set({
      status: "pending_review",
      approvalStatus: "needs_review",
      updatedAt: new Date(),
    })
    .where(eq(athletePassports.id, input.passportId));

  await submitForReview(db, "athlete_passport", input.passportId, {
    athleteId: input.athleteId,
    reason: input.reason ?? "Passport submitted for parent/operator review",
    reviewer: input.actor ? reviewerFromActor(input.actor) : undefined,
  });

  return { passportId: input.passportId, status: "pending_review" };
}

export async function approvePassport(
  db: DbClient,
  passportId: string,
  reviewer: Reviewer = DEFAULT_DEMO_REVIEWER,
) {
  const [passport] = await db
    .select()
    .from(athletePassports)
    .where(eq(athletePassports.id, passportId))
    .limit(1);

  if (!passport) throw new Error("Passport not found");

  await db
    .update(athletePassports)
    .set({
      approvalStatus: "approved",
      reviewedAt: new Date(),
      reviewedBy: reviewer.label,
      updatedAt: new Date(),
    })
    .where(eq(athletePassports.id, passportId));

  await approveEntity(db, "athlete_passport", passportId, reviewer, {
    athleteId: passport.athleteId,
  });

  return { passportId, approvalStatus: "approved" };
}

export async function rejectPassport(
  db: DbClient,
  passportId: string,
  reason: string,
  reviewer: Reviewer = DEFAULT_DEMO_REVIEWER,
) {
  const [passport] = await db
    .select()
    .from(athletePassports)
    .where(eq(athletePassports.id, passportId))
    .limit(1);

  if (!passport) throw new Error("Passport not found");

  await db
    .update(athletePassports)
    .set({
      approvalStatus: "rejected",
      status: "draft",
      reviewedAt: new Date(),
      reviewedBy: reviewer.label,
      metadata: {
        ...(passport.metadata ?? {}),
        rejectionReason: reason,
      },
      updatedAt: new Date(),
    })
    .where(eq(athletePassports.id, passportId));

  await rejectEntity(db, "athlete_passport", passportId, reason, reviewer, {
    athleteId: passport.athleteId,
  });

  return { passportId, approvalStatus: "rejected" };
}

async function promoteOwnedProofCardsForShare(
  db: DbExecutor,
  input: { athleteId: string; passportId: string },
) {
  await db
    .update(passportProofCards)
    .set({
      passportId: input.passportId,
      approvalStatus: "approved",
      visibility: "private_share",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(passportProofCards.athleteId, input.athleteId),
        or(
          eq(passportProofCards.passportId, input.passportId),
          isNull(passportProofCards.passportId),
        ),
      ),
    );
}

export async function publishAthletePassport(
  db: DbClient,
  input: PublishAthletePassportInput,
): Promise<PublishPassportResult> {
  assertPassportMutationAllowed(input.actor);

  const reviewer = input.reviewer ?? reviewerFromActor(input.actor);

  const [passport] = await db
    .select()
    .from(athletePassports)
    .where(
      and(
        eq(athletePassports.id, input.passportId),
        eq(athletePassports.athleteId, input.athleteId),
      ),
    )
    .limit(1);

  if (!passport) throw new Error("Passport not found");

  const ctx = await buildPassportContext(db, input.athleteId);
  const readiness = computePassportReadiness(ctx);
  const ownedProofCards = ctx.proofCards.filter(
    (card) => card.athleteId === input.athleteId,
  );
  const eligibility = evaluatePublicationEligibility({
    athleteId: input.athleteId,
    passport,
    readiness,
    ownedProofCards,
    expectedUpdatedAt: input.expectedUpdatedAt,
  });

  if (!eligibility.eligible) {
    throw new PassportPublicationEligibilityError(eligibility);
  }

  const publishedAt = new Date();
  const [published] = await db
    .update(athletePassports)
    .set({
      status: "published",
      visibility: "private_share",
      publishedAt,
      readinessScore: readiness.overallScore,
      readinessBreakdown: readiness as unknown as Record<string, unknown>,
      metadata: {
        ...(passport.metadata ?? {}),
        missingDataFlags: ctx.missingDataFlags,
      },
      updatedAt: publishedAt,
    })
    .where(
      and(
        eq(athletePassports.id, input.passportId),
        eq(athletePassports.athleteId, input.athleteId),
        eq(athletePassports.updatedAt, passport.updatedAt),
      ),
    )
    .returning({ id: athletePassports.id });

  if (!published) {
    throw new PassportPublicationEligibilityError(
      evaluatePublicationEligibility({
        athleteId: input.athleteId,
        passport: { ...passport, updatedAt: publishedAt },
        readiness,
        ownedProofCards,
        expectedUpdatedAt: passport.updatedAt,
      }),
    );
  }

  await promoteOwnedProofCardsForShare(db, {
    athleteId: input.athleteId,
    passportId: input.passportId,
  });

  await createReviewEvent(db, {
    entityType: "athlete_passport",
    entityId: input.passportId,
    athleteId: input.athleteId,
    eventType: "approved",
    reviewer,
    metadata: { action: "published", publishedAt: publishedAt.toISOString() },
  });

  return {
    passportId: input.passportId,
    status: "published",
    visibility: "private_share",
    publishedAt,
  };
}
