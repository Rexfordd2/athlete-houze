import "server-only";

import { and, eq, inArray, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { athleteDomainBarriers, athleteGraphEvidence } from "@/db/schema";
import type {
  AthleteDataVisibility,
  AthleteGraphDomain,
} from "@/db/schema/athlete-graph";
import { findRecentCheckIns } from "./repository";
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
 *
 * ## System signals are not viewer data
 *
 * `signals` and `reasons` are computed across *every* matching row, because
 * that is what deciding which check-in requests to create requires — a coach
 * who cannot read an academic barrier must still cause the guardian request
 * that barrier warrants. They are therefore system-side values and must never
 * reach a response.
 *
 * `records` carries the visibility of each row that fed those signals, so
 * `projectSupportSignalsForCaller` can rebuild a viewer-facing summary from
 * only the rows a given caller is entitled to read. Withholding is the
 * default: a row whose visibility is outside the caller's effective scope
 * contributes nothing, not even to a count.
 */

const DAY_MS = 86_400_000;

/** Barrier states that still need attention. Resolved work triggers nothing. */
const LIVE_BARRIER_STATUSES = ["open", "mitigating"] as const;

/**
 * Bounded read size. A single athlete having more live barriers or evidence
 * rows than this is not expected; the cap exists so a board render cannot turn
 * into an unbounded scan.
 */
const READ_LIMIT = 64;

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

/** A row reduced to what both the trigger and the projection need. */
export interface VisibilityTaggedRecord {
  visibility: AthleteDataVisibility;
}

export interface BarrierRecord extends VisibilityTaggedRecord {
  domain: AthleteGraphDomain;
}

export interface CheckInRecord extends VisibilityTaggedRecord {
  submittedAt: Date;
}

export interface DerivedSupportRecords {
  barriers: BarrierRecord[];
  filmEvidence: VisibilityTaggedRecord[];
  needsReviewEvidence: VisibilityTaggedRecord[];
  checkIns: CheckInRecord[];
  /** Account reference date when no readable check-in exists. */
  accountSince: Date | null;
  latestCheckInAt: Date | null;
  /** Latest check-in, else the supplied account reference date. */
  reviewAnchor: Date | null;
}

export interface DerivedSupportSignals {
  /** System-side triggers over all rows. Never render or serialize these. */
  signals: CheckInSignals;
  /** System-side provenance over all rows. Never render or serialize these. */
  reasons: string[];
  /** Visibility-tagged rows for per-caller projection. */
  records: DerivedSupportRecords;
}

export function wholeDaysBetween(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / DAY_MS));
}

/**
 * Build the plain-language provenance lines for a set of rows.
 *
 * Shared by the system-side reasons and the per-caller projection so the two
 * cannot describe the same situation in different words — the only difference
 * between them is which rows they were given.
 */
export function describeSupportSignals(input: {
  barrierDomains: readonly AthleteGraphDomain[];
  hasFilm?: boolean;
  filmAvailability?: "present" | "absent" | "withheld";
  needsReviewCount: number;
  latestCheckInAt: Date | null;
  overdueReviewDays: number | undefined;
}): string[] {
  const reasons: string[] = [];
  const film =
    input.filmAvailability ??
    (input.hasFilm ? ("present" as const) : ("absent" as const));

  if (film === "withheld") {
    reasons.push("No film available in your view");
  } else if (film === "absent") {
    reasons.push("No film or media evidence is saved on the Athlete Graph yet.");
  }
  if (input.needsReviewCount > 0) {
    reasons.push("At least one saved evidence item is marked needs review.");
  }
  if (input.barrierDomains.length > 0) {
    reasons.push(
      `Open barriers recorded in ${input.barrierDomains.length} domain${
        input.barrierDomains.length === 1 ? "" : "s"
      }.`,
    );
  }
  if (input.overdueReviewDays != null && input.overdueReviewDays >= 7) {
    reasons.push(
      input.latestCheckInAt
        ? `Last check-in was ${input.overdueReviewDays} days ago.`
        : `No check-in has ever been submitted (${input.overdueReviewDays} days since this record was created).`,
    );
  }

  return reasons;
}

export function uniqueDomains(
  barriers: readonly BarrierRecord[],
): AthleteGraphDomain[] {
  return [...new Set(barriers.map((row) => row.domain))];
}

export async function deriveSupportSignals(
  db: DbExecutor,
  input: DeriveSupportSignalsInput,
): Promise<DerivedSupportSignals> {
  const now = input.now ?? new Date();

  const [barriers, filmEvidence, needsReviewEvidence, checkIns] =
    await Promise.all([
      db
        .select({
          domain: athleteDomainBarriers.domain,
          visibility: athleteDomainBarriers.visibility,
        })
        .from(athleteDomainBarriers)
        .where(
          and(
            eq(athleteDomainBarriers.athleteId, input.athleteId),
            inArray(athleteDomainBarriers.status, [...LIVE_BARRIER_STATUSES]),
            isNull(athleteDomainBarriers.archivedAt),
          ),
        )
        .limit(READ_LIMIT),
      db
        .select({ visibility: athleteGraphEvidence.visibility })
        .from(athleteGraphEvidence)
        .where(
          and(
            eq(athleteGraphEvidence.athleteId, input.athleteId),
            eq(athleteGraphEvidence.kind, "media_ref"),
            isNull(athleteGraphEvidence.archivedAt),
          ),
        )
        .limit(READ_LIMIT),
      db
        .select({ visibility: athleteGraphEvidence.visibility })
        .from(athleteGraphEvidence)
        .where(
          and(
            eq(athleteGraphEvidence.athleteId, input.athleteId),
            eq(athleteGraphEvidence.approvalStatus, "needs_review"),
            isNull(athleteGraphEvidence.archivedAt),
          ),
        )
        .limit(READ_LIMIT),
      findRecentCheckIns(db, input.athleteId),
    ]);

  const latestCheckInAt = checkIns[0]?.submittedAt ?? null;

  const openBarrierDomains = uniqueDomains(barriers);

  const reviewAnchor = latestCheckInAt ?? input.since ?? null;
  const overdueReviewDays = reviewAnchor
    ? wholeDaysBetween(reviewAnchor, now)
    : undefined;

  const signals: CheckInSignals = {
    filmGap: filmEvidence.length === 0,
    coachVerifyNeeded: needsReviewEvidence.length > 0,
    academicFloorActive: openBarrierDomains.includes("academic_life_stability"),
    recoveryFloorActive: openBarrierDomains.includes("recovery_availability"),
    openBarrierDomains,
    overdueReviewDays,
  };

  return {
    signals,
    reasons: describeSupportSignals({
      barrierDomains: openBarrierDomains,
      hasFilm: filmEvidence.length > 0,
      needsReviewCount: needsReviewEvidence.length,
      latestCheckInAt,
      overdueReviewDays,
    }),
    records: {
      barriers,
      filmEvidence,
      needsReviewEvidence,
      checkIns,
      accountSince: input.since ?? null,
      latestCheckInAt,
      reviewAnchor,
    },
  };
}
