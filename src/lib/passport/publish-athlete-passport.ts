import { and, eq } from "drizzle-orm";
import type { DbClient, DbExecutor } from "@/db/client";
import { athletePassports, passportProofCards } from "@/db/schema";
import { assertDemoMutationAllowed, isDemoMutationsEnabled } from "@/lib/dev/mvp-guards";
import { createReviewEvent } from "@/lib/reviews/create-review-event";
import { approveEntity, rejectEntity, submitForReview } from "@/lib/reviews/review-entity";
import type { Reviewer } from "@/lib/reviews/types";
import { DEFAULT_DEMO_REVIEWER } from "@/lib/reviews/types";
import type { PublishPassportResult } from "./types";
import { DEFAULT_PUBLISH_READINESS_THRESHOLD } from "./types";

export interface PublishAthletePassportInput {
  athleteId: string;
  passportId: string;
  reviewer?: Reviewer;
  readinessThreshold?: number;
  allowWithoutReview?: boolean;
}

export async function submitPassportForReview(
  db: DbExecutor,
  input: { passportId: string; athleteId: string; reason?: string },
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

export async function publishAthletePassport(
  db: DbClient,
  input: PublishAthletePassportInput,
): Promise<PublishPassportResult> {
  assertDemoMutationAllowed();

  const threshold = input.readinessThreshold ?? DEFAULT_PUBLISH_READINESS_THRESHOLD;
  const reviewer = input.reviewer ?? DEFAULT_DEMO_REVIEWER;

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

  if (passport.approvalStatus === "rejected") {
    throw new Error("Rejected passport cannot be published");
  }

  const proofCards = await db
    .select({ id: passportProofCards.id })
    .from(passportProofCards)
    .where(eq(passportProofCards.passportId, input.passportId));

  if (proofCards.length === 0) {
    const athleteCards = await db
      .select({ id: passportProofCards.id })
      .from(passportProofCards)
      .where(eq(passportProofCards.athleteId, input.athleteId));
    if (athleteCards.length === 0) {
      throw new Error("Passport must have proof cards before publishing");
    }
  }

  if (passport.readinessScore < threshold) {
    throw new Error(
      `Passport readiness score (${passport.readinessScore}) is below threshold (${threshold})`,
    );
  }

  if (
    passport.humanReviewRequired &&
    passport.approvalStatus !== "approved" &&
    !input.allowWithoutReview
  ) {
    if (!isDemoMutationsEnabled()) {
      throw new Error("Approved review required before publishing");
    }
    throw new Error(
      "Passport requires approval before publishing. Approve passport first.",
    );
  }

  const publishedAt = new Date();

  await db
    .update(athletePassports)
    .set({
      status: "published",
      visibility: "private_share",
      publishedAt,
      updatedAt: publishedAt,
    })
    .where(eq(athletePassports.id, input.passportId));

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
