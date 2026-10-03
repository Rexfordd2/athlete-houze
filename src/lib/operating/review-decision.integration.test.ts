import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import {
  athleteDeliveryItems,
  athleteUserRelationships,
  athletes,
  evidenceReceipts,
  operatingConsents,
  operatingJobEvents,
  operatingJobs,
  reviewEvents,
  users,
} from "@/db/schema";
import type { AthleteRelationshipType } from "@/db/schema/ownership";
import { authorizeOperatingJob } from "./authorization";
import { createOperatingJob } from "./create";
import { beginOperatingPlanning, operatingPlanHash, recordOperatingProposal } from "./planning";
import {
  OperatingReviewError,
  approveOperatingJob,
  operatingReviewApprovalHash,
  rejectOperatingJob,
} from "./review-decision";
import { routeAuthorizedOperatingJob } from "./review-routing";

const databaseUrl = process.env.OPERATING_TEST_DATABASE_URL?.trim() ?? "";
const enabled = { env: { OPERATING_JOBS_ENABLED: "true" } };
const providerName = "planner";
const plan = {
  summary: "Prepare a proposal only",
  steps: ["Review the objective before any external action"],
  proposedAction: "Prepare a proposal only",
  nextAction: "Wait for authorization",
};
const secretReason =
  "Stop Bearer super-secret-token sk-test-abcdefghij api_key=pk_live_abcdef1234 now";

function assertLocalTestUrl(url: string): void {
  const host = new URL(url.replace(/^postgresql:/i, "http:")).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("operating review decision tests refuse non-local databases");
  }
}

function planHashOf(value: { planHash?: unknown } | null | undefined): string {
  return typeof value?.planHash === "string" ? value.planHash : "";
}

describe.skipIf(!databaseUrl)("operating review decisions on disposable postgres", () => {
  const sqlClient = postgres(databaseUrl, { max: 1 });
  const db = drizzle(sqlClient, { schema });
  const createdUserIds: string[] = [];

  beforeAll(() => {
    assertLocalTestUrl(databaseUrl);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      const athleteRows = await db
        .select({ id: athletes.id })
        .from(athletes)
        .where(inArray(athletes.userId, createdUserIds));
      const athleteIds = athleteRows.map((row) => row.id);
      if (athleteIds.length > 0) {
        await db.delete(reviewEvents).where(inArray(reviewEvents.athleteId, athleteIds));
      }
      await db.delete(athleteUserRelationships).where(
        athleteIds.length > 0
          ? or(
              inArray(athleteUserRelationships.userId, createdUserIds),
              inArray(athleteUserRelationships.athleteId, athleteIds),
            )
          : inArray(athleteUserRelationships.userId, createdUserIds),
      );
      for (const userId of createdUserIds) {
        await db.delete(athletes).where(eq(athletes.userId, userId));
        await db.delete(users).where(eq(users.id, userId));
      }
    }
    await sqlClient.end();
  });

  async function seedUser(label: string, role: "athlete" | "admin" = "athlete") {
    const [user] = await db
      .insert(users)
      .values({
        email: `${label}-${randomUUID()}@example.invalid`,
        fullName: label,
        role,
      })
      .returning();
    createdUserIds.push(user.id);
    return user;
  }

  async function seedCase(label: string) {
    const owner = await seedUser(`${label}-owner`);
    const reviewer = await seedUser(`${label}-reviewer`, "admin");
    const [athlete] = await db
      .insert(athletes)
      .values({ userId: owner.id, gradYear: 2028, displayName: label })
      .returning();
    const [consent] = await db
      .insert(operatingConsents)
      .values({
        athleteId: athlete.id,
        userId: owner.id,
        scope: "operating_jobs",
        status: "active",
        grantedAt: new Date(),
      })
      .returning();
    await db.insert(athleteUserRelationships).values([
      {
        athleteId: athlete.id,
        userId: owner.id,
        relationshipType: "athlete_self",
        status: "active",
        acceptedAt: new Date(),
      },
      {
        athleteId: athlete.id,
        userId: reviewer.id,
        relationshipType: "authorized_operator",
        status: "active",
        acceptedAt: new Date(),
      },
    ]);
    return { owner, reviewer, athlete, consent };
  }

  async function reviewReady(label: string, taskType = "outbound_communication") {
    const seeded = await seedCase(label);
    const queued = await createOperatingJob(
      db,
      {
        athleteId: seeded.athlete.id,
        userId: seeded.owner.id,
        objective: `Review ${taskType}`,
        taskType,
        idempotencyKey: `review-${randomUUID()}`,
        consentId: seeded.consent.id,
      },
      enabled,
    );
    await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      enabled,
    );
    const recorded = await recordOperatingProposal(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, plan },
      enabled,
    );
    const expectedPlanHash = planHashOf(recorded.resultRef);
    await authorizeOperatingJob(
      db,
      {
        jobId: queued.id,
        athleteId: seeded.athlete.id,
        actorUserId: seeded.owner.id,
        expectedPlanHash,
      },
      enabled,
    );
    const routed = await routeAuthorizedOperatingJob(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id },
      enabled,
    );
    return { ...seeded, job: routed, expectedPlanHash };
  }

  function approvalInput(prepared: Awaited<ReturnType<typeof reviewReady>>, reviewerUserId = prepared.reviewer.id) {
    return {
      jobId: prepared.job.id,
      athleteId: prepared.athlete.id,
      reviewerUserId,
      expectedPlanHash: prepared.expectedPlanHash,
      expectedProposalVersion: prepared.job.proposalVersion,
    };
  }

  async function eventsFor(jobId: string) {
    return db
      .select()
      .from(operatingJobEvents)
      .where(eq(operatingJobEvents.jobId, jobId))
      .orderBy(asc(operatingJobEvents.createdAt), asc(operatingJobEvents.id));
  }

  async function reviewsFor(jobId: string) {
    return db
      .select()
      .from(reviewEvents)
      .where(and(eq(reviewEvents.entityType, "operating_job"), eq(reviewEvents.entityId, jobId)))
      .orderBy(asc(reviewEvents.createdAt), asc(reviewEvents.id));
  }

  async function storedJob(jobId: string) {
    const [job] = await db.select().from(operatingJobs).where(eq(operatingJobs.id, jobId));
    return job;
  }

  function rejection(error: unknown) {
    return {
      code: error instanceof OperatingReviewError ? error.code : "other",
      message: error instanceof Error ? error.message : "",
    };
  }

  async function sideEffects(jobId: string) {
    const evidence = await db
      .select({ id: evidenceReceipts.id })
      .from(evidenceReceipts)
      .where(eq(evidenceReceipts.jobId, jobId));
    const deliveries = await db
      .select({ id: athleteDeliveryItems.id })
      .from(athleteDeliveryItems)
      .where(eq(athleteDeliveryItems.jobId, jobId));
    return { evidence: evidence.length, deliveries: deliveries.length };
  }

  it("approves a reviewed proposal without executing it", async () => {
    const prepared = await reviewReady("approve");
    const approved = await approveOperatingJob(db, approvalInput(prepared), enabled);
    const events = await eventsFor(prepared.job.id);
    const reviews = await reviewsFor(prepared.job.id);
    const effects = await sideEffects(prepared.job.id);
    const transition = events.find((event) => event.fromState === "awaiting_review");
    const expectedHash = operatingReviewApprovalHash({
      planHash: prepared.expectedPlanHash,
      proposalVersion: prepared.job.proposalVersion,
    });
    expect(approved.state).toBe("authorized");
    expect(approved.reviewState).toBe("approved");
    expect(approved.approvedProposalHash).toBe(expectedHash);
    expect(approved.authorizationPlanHash).toBe(prepared.expectedPlanHash);
    expect(approved.proposalVersion).toBe(1);
    expect(approved.resultRef).toEqual(prepared.job.resultRef);
    expect(approved.attemptCount).toBe(0);
    expect(approved.lockedBy).toBeNull();
    expect(approved.errorCode).toBeNull();
    expect(effects).toEqual({ evidence: 0, deliveries: 0 });
    expect(transition?.toState).toBe("authorized");
    expect(Object.keys(transition?.detail ?? {}).sort()).toEqual([
      "approvedProposalHash",
      "planHash",
      "proposalVersion",
      "review",
      "reviewerUserId",
    ]);
    expect(transition?.detail).toMatchObject({
      review: "approved",
      reviewerUserId: prepared.reviewer.id,
      planHash: prepared.expectedPlanHash,
      proposalVersion: 1,
      approvedProposalHash: expectedHash,
    });
    expect(JSON.stringify(transition?.detail)).not.toContain(plan.summary);
    expect(reviews.map((review) => review.eventType)).toEqual(["submitted", "approved"]);
    expect(reviews[0]?.reviewerId).toBeNull();
    expect(reviews[1]?.reviewerId).toBe(prepared.reviewer.id);
    expect(reviews[1]?.reviewerLabel).toBeNull();
    expect(reviews[1]?.reason).toBe("human_review_approved");
    expect(reviews[1]?.metadata).toMatchObject({
      planHash: prepared.expectedPlanHash,
      proposalVersion: 1,
      approvedProposalHash: expectedHash,
    });
    expect(JSON.stringify(reviews[1]?.metadata)).not.toContain(plan.summary);

    const routed = await routeAuthorizedOperatingJob(
      db,
      { jobId: prepared.job.id, athleteId: prepared.athlete.id },
      enabled,
    );
    expect(routed.state).toBe("authorized");
    expect(routed.reviewState).toBe("approved");
    expect(routed.updatedAt).toEqual(approved.updatedAt);
    expect((await reviewsFor(prepared.job.id)).filter((review) => review.eventType === "submitted")).toHaveLength(1);
    expect((await eventsFor(prepared.job.id)).filter((event) => event.toState === "awaiting_review")).toHaveLength(1);
  });

  it("rejects a reviewed proposal and stores only the sanitized reason", async () => {
    const prepared = await reviewReady("reject");
    const rejected = await rejectOperatingJob(
      db,
      { ...approvalInput(prepared), reason: secretReason },
      enabled,
    );
    const events = await eventsFor(prepared.job.id);
    const reviews = await reviewsFor(prepared.job.id);
    const transition = events.find((event) => event.toState === "cancelled");
    const serialized = JSON.stringify({
      error: rejected.errorMessage,
      reason: reviews[1]?.reason,
      detail: transition?.detail,
    });
    expect(rejected.state).toBe("cancelled");
    expect(rejected.reviewState).toBe("rejected");
    expect(rejected.approvedProposalHash).toBeNull();
    expect(rejected.errorCode).toBe("review_rejected");
    expect(rejected.attemptCount).toBe(0);
    expect(rejected.lockedBy).toBeNull();
    expect(serialized).not.toContain("Bearer super-secret-token");
    expect(serialized).not.toContain("sk-test-abcdefghij");
    expect(serialized).not.toContain("pk_live_abcdef1234");
    expect(rejected.errorMessage).toContain("[redacted]");
    expect(Object.keys(transition?.detail ?? {}).sort()).toEqual([
      "planHash",
      "proposalVersion",
      "review",
      "reviewerUserId",
    ]);
    expect(reviews.map((review) => review.eventType)).toEqual(["submitted", "rejected"]);
    expect(reviews[0]?.reviewerId).toBeNull();
    expect(reviews[1]?.reviewerId).toBe(prepared.reviewer.id);
    expect(reviews[1]?.reason).toBe(rejected.errorMessage);
    expect(Object.keys(reviews[1]?.metadata ?? {}).sort()).toEqual([
      "correlationId",
      "planHash",
      "proposalVersion",
    ]);
    expect(await sideEffects(prepared.job.id)).toEqual({ evidence: 0, deliveries: 0 });
  });

  it("replays an exact approval and rejects a different reviewer", async () => {
    const prepared = await reviewReady("approve-replay");
    const first = await approveOperatingJob(db, approvalInput(prepared), enabled);
    const second = await approveOperatingJob(db, approvalInput(prepared), enabled);
    expect(second.id).toBe(first.id);
    expect(second.approvedProposalHash).toBe(first.approvedProposalHash);
    expect(second.updatedAt).toEqual(first.updatedAt);
    expect((await reviewsFor(prepared.job.id)).filter((review) => review.eventType === "approved")).toHaveLength(1);
    expect((await eventsFor(prepared.job.id)).filter((event) => event.fromState === "awaiting_review")).toHaveLength(1);

    const other = await seedUser("approve-other-reviewer", "admin");
    await db.insert(athleteUserRelationships).values({
      athleteId: prepared.athlete.id,
      userId: other.id,
      relationshipType: "authorized_operator",
      status: "active",
      acceptedAt: new Date(),
    });
    const error = await approveOperatingJob(db, approvalInput(prepared, other.id), enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(error).toMatchObject({ code: "review_conflict" });
    expect((await storedJob(prepared.job.id))?.approvedProposalHash).toBe(first.approvedProposalHash);
    expect((await reviewsFor(prepared.job.id)).filter((review) => review.eventType === "approved")).toHaveLength(1);
  });

  it("replays an exact rejection and rejects a different reason", async () => {
    const prepared = await reviewReady("reject-replay");
    const reason = "Family declined this proposal";
    const first = await rejectOperatingJob(db, { ...approvalInput(prepared), reason }, enabled);
    const second = await rejectOperatingJob(db, { ...approvalInput(prepared), reason: `  ${reason}  ` }, enabled);
    expect(second.updatedAt).toEqual(first.updatedAt);
    expect((await reviewsFor(prepared.job.id)).filter((review) => review.eventType === "rejected")).toHaveLength(1);
    const error = await rejectOperatingJob(
      db,
      { ...approvalInput(prepared), reason: "A different decision" },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(error).toMatchObject({ code: "review_conflict" });
    expect((await reviewsFor(prepared.job.id)).filter((review) => review.eventType === "rejected")).toHaveLength(1);
  });

  it("rejects the opposite decision after approval or rejection", async () => {
    const approved = await reviewReady("conflict-approved");
    await approveOperatingJob(db, approvalInput(approved), enabled);
    const rejectAfter = await rejectOperatingJob(
      db,
      { ...approvalInput(approved), reason: "Too late" },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(rejectAfter).toMatchObject({ code: "review_conflict" });
    expect((await storedJob(approved.job.id))?.state).toBe("authorized");
    expect((await reviewsFor(approved.job.id)).map((review) => review.eventType)).toEqual([
      "submitted",
      "approved",
    ]);

    const rejected = await reviewReady("conflict-rejected");
    await rejectOperatingJob(db, { ...approvalInput(rejected), reason: "Declined" }, enabled);
    const approveAfter = await approveOperatingJob(db, approvalInput(rejected), enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(approveAfter).toMatchObject({ code: "review_conflict" });
    expect((await storedJob(rejected.job.id))?.reviewState).toBe("rejected");
    expect((await storedJob(rejected.job.id))?.approvedProposalHash).toBeNull();
    expect((await reviewsFor(rejected.job.id)).some((review) => review.eventType === "approved")).toBe(false);
  });

  it("rejects every non-operator relationship and the job owner", async () => {
    const roles: AthleteRelationshipType[] = ["athlete_self", "guardian", "coach", "trainer"];
    for (const relationshipType of roles) {
      const prepared = await reviewReady(`role-${relationshipType}`);
      const person = await seedUser(`role-user-${relationshipType}`);
      await db.insert(athleteUserRelationships).values({
        athleteId: prepared.athlete.id,
        userId: person.id,
        relationshipType,
        status: "active",
        acceptedAt: new Date(),
      });
      const error = await approveOperatingJob(db, approvalInput(prepared, person.id), enabled).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      expect(error).toMatchObject({ code: "unauthorized_reviewer" });
      expect((await storedJob(prepared.job.id))?.state).toBe("awaiting_review");
      expect((await reviewsFor(prepared.job.id)).some((review) => review.eventType === "approved")).toBe(false);
    }
    const prepared = await reviewReady("owner-reviewer");
    const error = await approveOperatingJob(db, approvalInput(prepared, prepared.owner.id), enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(error).toMatchObject({ code: "unauthorized_reviewer" });
    expect((await storedJob(prepared.job.id))?.reviewState).toBe("awaiting_review");
  });

  it("rejects a revoked reviewer, a disabled reviewer, a revoked owner, and revoked consent", async () => {
    const revokedReviewer = await reviewReady("revoked-reviewer");
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.userId, revokedReviewer.reviewer.id));
    const reviewerError = await approveOperatingJob(db, approvalInput(revokedReviewer), enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(reviewerError).toMatchObject({ code: "unauthorized_reviewer" });

    const disabled = await reviewReady("disabled-reviewer");
    await db.update(users).set({ accountStatus: "disabled" }).where(eq(users.id, disabled.reviewer.id));
    const disabledError = await rejectOperatingJob(
      db,
      { ...approvalInput(disabled), reason: "Cannot decide" },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(disabledError).toMatchObject({ code: "reviewer_inactive" });

    const revokedOwner = await reviewReady("revoked-owner");
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.userId, revokedOwner.owner.id));
    const ownerError = await approveOperatingJob(db, approvalInput(revokedOwner), enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(ownerError).toMatchObject({ code: "unauthorized_athlete" });

    const revokedConsent = await reviewReady("revoked-consent");
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, revokedConsent.consent.id));
    const consentError = await approveOperatingJob(db, approvalInput(revokedConsent), enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(consentError).toMatchObject({ code: "consent_inactive" });

    for (const prepared of [revokedReviewer, disabled, revokedOwner, revokedConsent]) {
      const stored = await storedJob(prepared.job.id);
      expect(stored?.state).toBe("awaiting_review");
      expect(stored?.reviewState).toBe("awaiting_review");
      expect(stored?.approvedProposalHash).toBeNull();
      expect((await reviewsFor(prepared.job.id)).map((review) => review.eventType)).toEqual(["submitted"]);
    }
  });

  it("rejects a stale plan hash or proposal version", async () => {
    const staleHash = await reviewReady("stale-hash");
    const hashError = await approveOperatingJob(
      db,
      { ...approvalInput(staleHash), expectedPlanHash: operatingPlanHash({ ...plan, summary: "Other" }) },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(hashError).toMatchObject({ code: "stale_review" });

    const staleVersion = await reviewReady("stale-version");
    const versionError = await approveOperatingJob(
      db,
      { ...approvalInput(staleVersion), expectedProposalVersion: 2 },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(versionError).toMatchObject({ code: "stale_review" });
    for (const prepared of [staleHash, staleVersion]) {
      expect((await storedJob(prepared.job.id))?.state).toBe("awaiting_review");
      expect((await reviewsFor(prepared.job.id)).some((review) => review.eventType === "approved")).toBe(false);
    }
  });

  it("rejects a missing or tampered submitted review without recreating it", async () => {
    const missing = await reviewReady("missing-submitted");
    await db
      .delete(reviewEvents)
      .where(and(eq(reviewEvents.entityId, missing.job.id), eq(reviewEvents.eventType, "submitted")));
    const missingError = await approveOperatingJob(db, approvalInput(missing), enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(missingError).toMatchObject({ code: "review_request_invalid" });
    expect(await reviewsFor(missing.job.id)).toHaveLength(0);

    const hashTamper = await reviewReady("submitted-hash");
    const [hashRow] = await reviewsFor(hashTamper.job.id);
    await db
      .update(reviewEvents)
      .set({ metadata: { ...(hashRow?.metadata ?? {}), planHash: "f".repeat(64) } })
      .where(eq(reviewEvents.id, hashRow!.id));
    const hashError = await approveOperatingJob(db, approvalInput(hashTamper), enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(hashError).toMatchObject({ code: "review_request_invalid" });

    const versionTamper = await reviewReady("submitted-version");
    const [versionRow] = await reviewsFor(versionTamper.job.id);
    await db
      .update(reviewEvents)
      .set({ metadata: { ...(versionRow?.metadata ?? {}), proposalVersion: 9 } })
      .where(eq(reviewEvents.id, versionRow!.id));
    const versionError = await rejectOperatingJob(
      db,
      { ...approvalInput(versionTamper), reason: "Version drifted" },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(versionError).toMatchObject({ code: "review_request_invalid" });
    for (const prepared of [hashTamper, versionTamper]) {
      const stored = await storedJob(prepared.job.id);
      expect(stored?.state).toBe("awaiting_review");
      expect(stored?.approvedProposalHash).toBeNull();
      expect((await reviewsFor(prepared.job.id)).some((review) => review.eventType !== "submitted")).toBe(false);
    }
  });

  it("rejects plan, authorization hash, and proposal version tampering", async () => {
    const labels = ["plan-body", "plan-hash", "authorization-hash", "proposal-version"] as const;
    for (const label of labels) {
      const prepared = await reviewReady(`tamper-${label}`);
      const original = prepared.job.resultRef as { plan: typeof plan; planHash: string };
      if (label === "plan-body") {
        await db
          .update(operatingJobs)
          .set({
            resultRef: {
              plan: { ...original.plan, proposedAction: "Tampered action" },
              planHash: original.planHash,
            },
          })
          .where(eq(operatingJobs.id, prepared.job.id));
      } else if (label === "plan-hash") {
        await db
          .update(operatingJobs)
          .set({
            resultRef: { plan: original.plan, planHash: operatingPlanHash({ ...plan, summary: "Other" }) },
          })
          .where(eq(operatingJobs.id, prepared.job.id));
      } else if (label === "authorization-hash") {
        await db
          .update(operatingJobs)
          .set({ authorizationPlanHash: operatingPlanHash({ ...plan, summary: "Other hash" }) })
          .where(eq(operatingJobs.id, prepared.job.id));
      } else {
        await db
          .update(operatingJobs)
          .set({ proposalVersion: 2 })
          .where(eq(operatingJobs.id, prepared.job.id));
      }
      const error = await approveOperatingJob(db, approvalInput(prepared), enabled).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(prepared.job.id);
      expect(error?.code === "stale_review" || error?.code === "invalid_plan").toBe(true);
      expect(stored?.state).toBe("awaiting_review");
      expect(stored?.reviewState).toBe("awaiting_review");
      expect(stored?.approvedProposalHash).toBeNull();
      expect((await reviewsFor(prepared.job.id)).some((review) => review.eventType === "approved")).toBe(false);
    }
  });

  it("does not decide an internal-safe job or a review gate that policy no longer requires", async () => {
    const owner = await seedUser("baseline-owner");
    const reviewer = await seedUser("baseline-reviewer", "admin");
    const [athlete] = await db
      .insert(athletes)
      .values({ userId: owner.id, gradYear: 2028, displayName: "baseline" })
      .returning();
    const [consent] = await db
      .insert(operatingConsents)
      .values({
        athleteId: athlete.id,
        userId: owner.id,
        scope: "operating_jobs",
        status: "active",
        grantedAt: new Date(),
      })
      .returning();
    await db.insert(athleteUserRelationships).values([
      {
        athleteId: athlete.id,
        userId: owner.id,
        relationshipType: "athlete_self",
        status: "active",
        acceptedAt: new Date(),
      },
      {
        athleteId: athlete.id,
        userId: reviewer.id,
        relationshipType: "authorized_operator",
        status: "active",
        acceptedAt: new Date(),
      },
    ]);
    const queued = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: owner.id,
        objective: "Measure only",
        taskType: "baseline_measurement",
        idempotencyKey: `baseline-${randomUUID()}`,
        consentId: consent.id,
      },
      enabled,
    );
    await beginOperatingPlanning(db, { jobId: queued.id, athleteId: athlete.id, providerName }, enabled);
    const recorded = await recordOperatingProposal(
      db,
      { jobId: queued.id, athleteId: athlete.id, plan },
      enabled,
    );
    const expectedPlanHash = planHashOf(recorded.resultRef);
    await authorizeOperatingJob(
      db,
      { jobId: queued.id, athleteId: athlete.id, actorUserId: owner.id, expectedPlanHash },
      enabled,
    );
    const input = {
      jobId: queued.id,
      athleteId: athlete.id,
      reviewerUserId: reviewer.id,
      expectedPlanHash,
      expectedProposalVersion: 1,
    };
    const approveError = await approveOperatingJob(db, input, enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const rejectError = await rejectOperatingJob(db, { ...input, reason: "Not a review" }, enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(approveError).toMatchObject({ code: "review_not_required" });
    expect(rejectError).toMatchObject({ code: "review_not_required" });
    expect(await reviewsFor(queued.id)).toHaveLength(0);
    expect((await storedJob(queued.id))?.reviewState).toBe("not_required");

    const stricter = await reviewReady("stricter-baseline", "baseline_measurement");
    await db
      .update(operatingJobs)
      .set({ authorizationPolicy: "human_review_required" })
      .where(eq(operatingJobs.id, stricter.job.id));
    await routeAuthorizedOperatingJob(db, { jobId: stricter.job.id, athleteId: stricter.athlete.id }, enabled);
    const stricterApproved = await approveOperatingJob(db, approvalInput(stricter), enabled);
    expect(stricterApproved.reviewState).toBe("approved");

    const closed = await reviewReady("policy-closed", "baseline_measurement");
    await db
      .update(operatingJobs)
      .set({ authorizationPolicy: "human_review_required" })
      .where(eq(operatingJobs.id, closed.job.id));
    await routeAuthorizedOperatingJob(db, { jobId: closed.job.id, athleteId: closed.athlete.id }, enabled);
    await db
      .update(operatingJobs)
      .set({ authorizationPolicy: "internal_safe" })
      .where(eq(operatingJobs.id, closed.job.id));
    const closedError = await approveOperatingJob(db, approvalInput(closed), enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(closedError).toMatchObject({ code: "review_not_required" });
    expect((await storedJob(closed.job.id))?.state).toBe("awaiting_review");

    const unknown = await reviewReady("unknown-stored-safe", "totally_unknown_future_action");
    await db
      .update(operatingJobs)
      .set({ authorizationPolicy: "internal_safe" })
      .where(eq(operatingJobs.id, unknown.job.id));
    const unknownApproved = await approveOperatingJob(db, approvalInput(unknown), enabled);
    expect(unknownApproved.state).toBe("authorized");
    expect(unknownApproved.reviewState).toBe("approved");
  });

  it("rolls back approval and rejection when either audit insert fails", async () => {
    const cases = [
      {
        name: "approval-event",
        mode: "approve" as const,
        install: [
          `CREATE OR REPLACE FUNCTION operating_phase2h_fail_approval_event() RETURNS trigger AS $$
          BEGIN
            IF NEW.from_state = 'awaiting_review' AND NEW.to_state = 'authorized' THEN
              RAISE EXCEPTION 'phase2h forced approval event failure';
            END IF;
            RETURN NEW;
          END;
          $$ LANGUAGE plpgsql`,
          `CREATE TRIGGER operating_phase2h_fail_approval_event
          BEFORE INSERT ON operating_job_events
          FOR EACH ROW EXECUTE FUNCTION operating_phase2h_fail_approval_event()`,
        ],
        cleanup: [
          `DROP TRIGGER IF EXISTS operating_phase2h_fail_approval_event ON operating_job_events`,
          `DROP FUNCTION IF EXISTS operating_phase2h_fail_approval_event()`,
        ],
      },
      {
        name: "approval-review",
        mode: "approve" as const,
        install: [
          `CREATE OR REPLACE FUNCTION operating_phase2h_fail_approval_review() RETURNS trigger AS $$
          BEGIN
            IF NEW.entity_type = 'operating_job' AND NEW.event_type = 'approved' THEN
              RAISE EXCEPTION 'phase2h forced approval review failure';
            END IF;
            RETURN NEW;
          END;
          $$ LANGUAGE plpgsql`,
          `CREATE TRIGGER operating_phase2h_fail_approval_review
          BEFORE INSERT ON review_events
          FOR EACH ROW EXECUTE FUNCTION operating_phase2h_fail_approval_review()`,
        ],
        cleanup: [
          `DROP TRIGGER IF EXISTS operating_phase2h_fail_approval_review ON review_events`,
          `DROP FUNCTION IF EXISTS operating_phase2h_fail_approval_review()`,
        ],
      },
      {
        name: "rejection-event",
        mode: "reject" as const,
        install: [
          `CREATE OR REPLACE FUNCTION operating_phase2h_fail_rejection_event() RETURNS trigger AS $$
          BEGIN
            IF NEW.from_state = 'awaiting_review' AND NEW.to_state = 'cancelled' THEN
              RAISE EXCEPTION 'phase2h forced rejection event failure';
            END IF;
            RETURN NEW;
          END;
          $$ LANGUAGE plpgsql`,
          `CREATE TRIGGER operating_phase2h_fail_rejection_event
          BEFORE INSERT ON operating_job_events
          FOR EACH ROW EXECUTE FUNCTION operating_phase2h_fail_rejection_event()`,
        ],
        cleanup: [
          `DROP TRIGGER IF EXISTS operating_phase2h_fail_rejection_event ON operating_job_events`,
          `DROP FUNCTION IF EXISTS operating_phase2h_fail_rejection_event()`,
        ],
      },
      {
        name: "rejection-review",
        mode: "reject" as const,
        install: [
          `CREATE OR REPLACE FUNCTION operating_phase2h_fail_rejection_review() RETURNS trigger AS $$
          BEGIN
            IF NEW.entity_type = 'operating_job' AND NEW.event_type = 'rejected' THEN
              RAISE EXCEPTION 'phase2h forced rejection review failure';
            END IF;
            RETURN NEW;
          END;
          $$ LANGUAGE plpgsql`,
          `CREATE TRIGGER operating_phase2h_fail_rejection_review
          BEFORE INSERT ON review_events
          FOR EACH ROW EXECUTE FUNCTION operating_phase2h_fail_rejection_review()`,
        ],
        cleanup: [
          `DROP TRIGGER IF EXISTS operating_phase2h_fail_rejection_review ON review_events`,
          `DROP FUNCTION IF EXISTS operating_phase2h_fail_rejection_review()`,
        ],
      },
    ];
    for (const failure of cases) {
      const prepared = await reviewReady(failure.name);
      try {
        for (const statement of failure.install) {
          await sqlClient.unsafe(statement);
        }
        const attempt =
          failure.mode === "approve"
            ? approveOperatingJob(db, approvalInput(prepared), enabled)
            : rejectOperatingJob(db, { ...approvalInput(prepared), reason: "Should roll back" }, enabled);
        const error = await attempt.then(
          () => null,
          (caught: unknown) => rejection(caught),
        );
        const stored = await storedJob(prepared.job.id);
        expect(error).toMatchObject({ code: "decision_failed" });
        expect(stored?.state).toBe("awaiting_review");
        expect(stored?.reviewState).toBe("awaiting_review");
        expect(stored?.approvedProposalHash).toBeNull();
        expect(stored?.errorCode).toBeNull();
        expect(stored?.errorMessage).toBeNull();
        expect((await reviewsFor(prepared.job.id)).map((review) => review.eventType)).toEqual(["submitted"]);
        expect((await eventsFor(prepared.job.id)).some((event) => event.fromState === "awaiting_review")).toBe(false);
      } finally {
        for (const statement of failure.cleanup) {
          await sqlClient.unsafe(statement);
        }
      }
    }
  });

  it("rejects invalid reasons, a disabled kill switch, and the wrong athlete", async () => {
    const prepared = await reviewReady("guards");
    const blank = await rejectOperatingJob(db, { ...approvalInput(prepared), reason: "   " }, enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const long = await rejectOperatingJob(
      db,
      { ...approvalInput(prepared), reason: "x".repeat(301) },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const disabled = await approveOperatingJob(db, approvalInput(prepared), {
      env: { OPERATING_JOBS_ENABLED: "false" },
    }).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const wrongAthlete = await approveOperatingJob(
      db,
      { ...approvalInput(prepared), athleteId: prepared.owner.id },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(blank).toMatchObject({ code: "invalid_reason" });
    expect(long).toMatchObject({ code: "invalid_reason" });
    expect(disabled).toMatchObject({ code: "disabled" });
    expect(wrongAthlete).toMatchObject({ code: "not_found" });
    expect(wrongAthlete?.message).not.toContain(plan.summary);
    expect((await storedJob(prepared.job.id))?.state).toBe("awaiting_review");
  });

  it("resolves concurrent identical approvals to one decision", async () => {
    const prepared = await reviewReady("concurrent-approve", "nil_commercial");
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    try {
      const [first, second] = await Promise.all([
        approveOperatingJob(drizzle(leftClient, { schema }), approvalInput(prepared), enabled),
        approveOperatingJob(drizzle(rightClient, { schema }), approvalInput(prepared), enabled),
      ]);
      const stored = await storedJob(prepared.job.id);
      expect(first.id).toBe(second.id);
      expect(stored?.state).toBe("authorized");
      expect(stored?.reviewState).toBe("approved");
      expect(stored?.approvedProposalHash).toBe(first.approvedProposalHash);
      expect((await eventsFor(prepared.job.id)).filter((event) => event.fromState === "awaiting_review")).toHaveLength(
        1,
      );
      expect((await reviewsFor(prepared.job.id)).filter((review) => review.eventType === "approved")).toHaveLength(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });

  it("resolves concurrent identical rejections to one decision", async () => {
    const prepared = await reviewReady("concurrent-reject", "compliance_action");
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    const input = { ...approvalInput(prepared), reason: "Duplicate rejection" };
    try {
      const [first, second] = await Promise.all([
        rejectOperatingJob(drizzle(leftClient, { schema }), input, enabled),
        rejectOperatingJob(drizzle(rightClient, { schema }), input, enabled),
      ]);
      expect(first.state).toBe("cancelled");
      expect(second.reviewState).toBe("rejected");
      expect((await eventsFor(prepared.job.id)).filter((event) => event.toState === "cancelled")).toHaveLength(1);
      expect((await reviewsFor(prepared.job.id)).filter((review) => review.eventType === "rejected")).toHaveLength(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });

  it("lets only one of approve or reject win a race", async () => {
    const prepared = await reviewReady("concurrent-race", "external_share");
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    try {
      const results = await Promise.allSettled([
        approveOperatingJob(drizzle(leftClient, { schema }), approvalInput(prepared), enabled),
        rejectOperatingJob(
          drizzle(rightClient, { schema }),
          { ...approvalInput(prepared), reason: "Race rejection" },
          enabled,
        ),
      ]);
      const failures = results.filter((result) => result.status === "rejected");
      expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      expect(failures).toHaveLength(1);
      expect(rejection(failures[0]?.status === "rejected" ? failures[0].reason : null).code).toBe("review_conflict");
      const reviews = await reviewsFor(prepared.job.id);
      const decisions = reviews.filter((review) => review.eventType === "approved" || review.eventType === "rejected");
      const stored = await storedJob(prepared.job.id);
      expect(decisions).toHaveLength(1);
      expect(reviews.some((review) => review.eventType === "submitted")).toBe(true);
      if (decisions[0]?.eventType === "approved") {
        expect(stored?.state).toBe("authorized");
        expect(stored?.reviewState).toBe("approved");
      } else {
        expect(stored?.state).toBe("cancelled");
        expect(stored?.reviewState).toBe("rejected");
        expect(stored?.approvedProposalHash).toBeNull();
      }
      expect((await eventsFor(prepared.job.id)).filter((event) => event.fromState === "awaiting_review")).toHaveLength(
        1,
      );
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });
});
