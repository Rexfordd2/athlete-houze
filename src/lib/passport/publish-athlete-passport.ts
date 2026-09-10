import { and, eq, inArray, ne } from "drizzle-orm";
import type { DbClient, DbExecutor } from "@/db/client";
import { athletePassports, passportProofCards } from "@/db/schema";
import { createReviewEvent } from "@/lib/reviews/create-review-event";
import { approveEntity, rejectEntity, submitForReview } from "@/lib/reviews/review-entity";
import type { Reviewer } from "@/lib/reviews/types";
import { DEFAULT_DEMO_REVIEWER } from "@/lib/reviews/types";
import {
  buildApprovedShareScope,
  listProofCardsToPromote,
  parseApprovedShareScope,
  type ProofCardShareFields,
} from "./approved-share-scope";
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

async function loadPassportProofCards(
  db: DbExecutor,
  passportId: string,
): Promise<ProofCardShareFields[]> {
  return db
    .select()
    .from(passportProofCards)
    .where(eq(passportProofCards.passportId, passportId));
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

  const cards = await loadPassportProofCards(db, passportId);
  const reviewedAt = new Date();
  const approvedShareScope = buildApprovedShareScope(cards, {
    athleteId: passport.athleteId,
    passportId,
    reviewedBy: reviewer.label,
    reviewedAt,
  });
  const metadata = {
    ...(passport.metadata ?? {}),
    approvedShareScope,
    reviewScopeStale: false,
  };

  await db
    .update(athletePassports)
    .set({
      approvalStatus: "approved",
      reviewedAt,
      reviewedBy: reviewer.label,
      metadata,
      updatedAt: reviewedAt,
    })
    .where(eq(athletePassports.id, passportId));

  await approveEntity(db, "athlete_passport", passportId, reviewer, {
    athleteId: passport.athleteId,
    metadata: {
      action: "approved_share_scope",
      approvedProofCardIds: approvedShareScope.cards.map((card) => card.id),
      approvedProofCardCount: approvedShareScope.cards.length,
    },
    metadataPatch: {
      approvedShareScope,
      reviewScopeStale: false,
    },
  });

  if (passport.status === "published") {
    await promoteApprovedProofCardsForShare(db, {
      athleteId: passport.athleteId,
      passportId,
      cards,
      scope: approvedShareScope,
    });
  }

  return {
    passportId,
    approvalStatus: "approved" as const,
    approvedProofCardCount: approvedShareScope.cards.length,
  };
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

type PromotedCardSnapshot = {
  id: string;
  approvalStatus: ProofCardShareFields["approvalStatus"];
  visibility: ProofCardShareFields["visibility"];
  updatedAt: Date;
};

async function revertPromotedProofCards(
  db: DbExecutor,
  promoted: PromotedCardSnapshot[],
) {
  for (const card of promoted) {
    await db
      .update(passportProofCards)
      .set({
        approvalStatus: card.approvalStatus,
        visibility: card.visibility,
        updatedAt: card.updatedAt,
      })
      .where(eq(passportProofCards.id, card.id));
  }
}

async function revertPassportPublication(
  db: DbExecutor,
  input: {
    passportId: string;
    athleteId: string;
    status: string;
    visibility: string;
    publishedAt: Date | null;
    updatedAt: Date;
    readinessScore: number;
    readinessBreakdown: Record<string, unknown>;
    metadata: Record<string, unknown>;
  },
) {
  await db
    .update(athletePassports)
    .set({
      status: input.status as "draft" | "pending_review" | "published" | "archived",
      visibility: input.visibility as "internal" | "private_share" | "public_demo",
      publishedAt: input.publishedAt,
      readinessScore: input.readinessScore,
      readinessBreakdown: input.readinessBreakdown,
      metadata: input.metadata,
      updatedAt: input.updatedAt,
    })
    .where(
      and(
        eq(athletePassports.id, input.passportId),
        eq(athletePassports.athleteId, input.athleteId),
      ),
    );
}

/**
 * Promote only the exact cards the reviewer approved, with matching content.
 * Rejected, unlinked, excluded, and post-approval edited cards stay private.
 */
async function promoteApprovedProofCardsForShare(
  db: DbExecutor,
  input: {
    athleteId: string;
    passportId: string;
    cards: ProofCardShareFields[];
    scope: ReturnType<typeof parseApprovedShareScope>;
  },
): Promise<PromotedCardSnapshot[]> {
  const toPromote = listProofCardsToPromote(input.cards, input, input.scope);
  if (toPromote.length === 0) return [];

  const ids = toPromote.map((card) => card.id);
  const now = new Date();
  const updated = await db
    .update(passportProofCards)
    .set({
      approvalStatus: "approved",
      visibility: "private_share",
      updatedAt: now,
    })
    .where(
      and(
        eq(passportProofCards.athleteId, input.athleteId),
        eq(passportProofCards.passportId, input.passportId),
        inArray(passportProofCards.id, ids),
        ne(passportProofCards.approvalStatus, "rejected"),
      ),
    )
    .returning({
      id: passportProofCards.id,
    });

  const updatedIds = new Set((updated ?? []).map((row) => row.id));
  const promoted: PromotedCardSnapshot[] = [];
  for (const card of toPromote) {
    if (!updatedIds.has(card.id)) continue;
    promoted.push({
      id: card.id,
      approvalStatus: card.approvalStatus,
      visibility: card.visibility,
      updatedAt: card.updatedAt,
    });
  }
  return promoted;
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

  const linkedCards = await loadPassportProofCards(db, input.passportId);
  const scope = parseApprovedShareScope(passport.metadata);
  const publishedAt = new Date();
  const previous = {
    passportId: input.passportId,
    athleteId: input.athleteId,
    status: passport.status,
    visibility: passport.visibility,
    publishedAt: passport.publishedAt,
    updatedAt: passport.updatedAt,
    readinessScore: passport.readinessScore,
    readinessBreakdown: passport.readinessBreakdown,
    metadata: passport.metadata ?? {},
  };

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

  let promoted: PromotedCardSnapshot[] = [];
  try {
    promoted = await promoteApprovedProofCardsForShare(db, {
      athleteId: input.athleteId,
      passportId: input.passportId,
      cards: linkedCards,
      scope,
    });
  } catch (error) {
    try {
      await revertPromotedProofCards(db, promoted);
    } finally {
      await revertPassportPublication(db, previous);
    }
    throw error;
  }

  await createReviewEvent(db, {
    entityType: "athlete_passport",
    entityId: input.passportId,
    athleteId: input.athleteId,
    eventType: "approved",
    reviewer,
    metadata: {
      action: "published",
      publishedAt: publishedAt.toISOString(),
      approvedProofCardIds: (scope?.cards ?? []).map((card) => card.id),
      promotedProofCardIds: promoted.map((card) => card.id),
    },
  });

  return {
    passportId: input.passportId,
    status: "published",
    visibility: "private_share",
    publishedAt,
  };
}
