import "server-only";

import { and, eq, inArray, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { athleteDomainBarriers, athleteGraphEvidence } from "@/db/schema";
import type { AthleteGraphDomain } from "@/db/schema/athlete-graph";
import { findLatestCheckInAt } from "./repository";
import type { CheckInSignals } from "./types";

/**
 * Derive Parent/Coach Board trigger signals from records that actually exist.
 *
 * Every value here is read from a saved row. Nothing is assumed: an athlete
 * with no barriers has no barrier signal, and an athlete with no check-in
 * history is measured from the account reference date the caller supplies
 * rather than being reported as overdue by a fixed number of days.
 *
 * These are bounded reads with no writes, so the board can render without
 * mutating anything.
 */

const DAY_MS = 86_400_000;

/** Barrier states that still need attention. Resolved work triggers nothing. */
const LIVE_BARRIER_STATUSES = ["open", "mitigating"] as const;

export interface DeriveSupportSignalsInput {
  athleteId: string;
  /**
   * Fallback start date when the athlete has never had a check-in — normally
   * the athlete record's creation date. Without it, review age is unknown
   * rather than zero.
   */
  since?: Date | null;
  now?: Date;
}

export interface DerivedSupportSignals {
  signals: CheckInSignals;
  /** Plain-language provenance for each signal that is on. */
  reasons: string[];
}

function wholeDaysBetween(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / DAY_MS));
}

export async function deriveSupportSignals(
  db: DbExecutor,
  input: DeriveSupportSignalsInput,
): Promise<DerivedSupportSignals> {
  const now = input.now ?? new Date();

  const [barriers, filmEvidence, reviewEvidence, latestCheckInAt] =
    await Promise.all([
      db
        .select({ domain: athleteDomainBarriers.domain })
        .from(athleteDomainBarriers)
        .where(
          and(
            eq(athleteDomainBarriers.athleteId, input.athleteId),
            inArray(athleteDomainBarriers.status, [...LIVE_BARRIER_STATUSES]),
            isNull(athleteDomainBarriers.archivedAt),
          ),
        )
        .limit(64),
      db
        .select({ id: athleteGraphEvidence.id })
        .from(athleteGraphEvidence)
        .where(
          and(
            eq(athleteGraphEvidence.athleteId, input.athleteId),
            eq(athleteGraphEvidence.kind, "media_ref"),
            isNull(athleteGraphEvidence.archivedAt),
          ),
        )
        .limit(1),
      db
        .select({ id: athleteGraphEvidence.id })
        .from(athleteGraphEvidence)
        .where(
          and(
            eq(athleteGraphEvidence.athleteId, input.athleteId),
            eq(athleteGraphEvidence.approvalStatus, "needs_review"),
            isNull(athleteGraphEvidence.archivedAt),
          ),
        )
        .limit(1),
      findLatestCheckInAt(db, input.athleteId),
    ]);

  const openBarrierDomains = [
    ...new Set(barriers.map((row) => row.domain)),
  ] as AthleteGraphDomain[];

  const reviewAnchor = latestCheckInAt ?? input.since ?? null;
  const overdueReviewDays = reviewAnchor
    ? wholeDaysBetween(reviewAnchor, now)
    : undefined;

  const signals: CheckInSignals = {
    filmGap: filmEvidence.length === 0,
    coachVerifyNeeded: reviewEvidence.length > 0,
    academicFloorActive: openBarrierDomains.includes("academic_life_stability"),
    recoveryFloorActive: openBarrierDomains.includes("recovery_availability"),
    openBarrierDomains,
    overdueReviewDays,
  };

  const reasons: string[] = [];
  if (signals.filmGap) {
    reasons.push("No film or media evidence is saved on the Athlete Graph yet.");
  }
  if (signals.coachVerifyNeeded) {
    reasons.push("At least one saved evidence item is marked needs review.");
  }
  if (openBarrierDomains.length > 0) {
    reasons.push(
      `Open barriers recorded in ${openBarrierDomains.length} domain${
        openBarrierDomains.length === 1 ? "" : "s"
      }.`,
    );
  }
  if (overdueReviewDays != null && overdueReviewDays >= 7) {
    reasons.push(
      latestCheckInAt
        ? `Last check-in was ${overdueReviewDays} days ago.`
        : `No check-in has ever been submitted (${overdueReviewDays} days since this record was created).`,
    );
  }

  return { signals, reasons };
}
