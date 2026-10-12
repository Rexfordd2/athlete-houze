/**
 * What one viewer is allowed to see.
 *
 * Another family, a coach, and anyone else without this athlete's authorization
 * receives no records. Withdrawn consent hides the links from those viewers
 * and keeps them visible to the athlete and guardian so they can remove them.
 */

import { portfolioNextAction } from "./next-action";
import { portfolioProviderSync } from "./provider-posture";
import {
  PORTFOLIO_RECHECK_PATH,
  UNVERIFIED_LINK_NOTE,
} from "./statements";
import {
  consentFor,
  consentStanding,
} from "./store";
import type {
  PortfolioActor,
  PortfolioLinkProjection,
  PortfolioLinkRecord,
  PortfolioLinkStanding,
  PortfolioLinkState,
  PortfolioProjection,
} from "./types";
import {
  PORTFOLIO_PROVIDER_LABELS,
  PORTFOLIO_RELATIONSHIP_LABELS,
} from "./types";

function standingOf(record: PortfolioLinkRecord, now: Date): PortfolioLinkStanding {
  if (record.brokenAt) return "broken";
  const expiry = Date.parse(record.expiresAt);
  if (Number.isFinite(expiry) && expiry <= now.getTime()) return "stale";
  return "ok";
}

function suppliedByLabel(role: "athlete" | "guardian"): string {
  return role === "guardian" ? "Your guardian" : "You";
}

function projectRecord(
  record: PortfolioLinkRecord,
  now: Date,
): PortfolioLinkProjection {
  const sync = portfolioProviderSync();
  return {
    id: record.id,
    provider: record.provider,
    providerLabel: PORTFOLIO_PROVIDER_LABELS[record.provider],
    relationship: record.relationship,
    relationshipLabel: PORTFOLIO_RELATIONSHIP_LABELS[record.relationship],
    providerSync: sync,
    providerSyncLabel: "Unavailable / planned",
    canonicalUrl: record.canonicalUrl,
    embedUrl: record.embedUrl,
    capturedAt: record.capturedAt,
    suppliedByLabel: suppliedByLabel(record.suppliedByRole),
    standing: standingOf(record, now),
    verified:
      record.importFact?.verifiedExplanation ?? UNVERIFIED_LINK_NOTE,
    recheckBy: record.recheckBy,
    expiresAt: record.expiresAt,
    recheckPath: PORTFOLIO_RECHECK_PATH,
    importStatement: record.importFact?.statement ?? null,
  };
}

export function projectPortfolioLinks(
  state: PortfolioLinkState,
  actor: PortfolioActor,
  now: Date,
):
  | { ok: true; projection: PortfolioProjection }
  | { ok: false; reason: "permission_absent"; detail: string } {
  if (
    actor.athleteId === "" ||
    !actor.authorizedAthleteIds.includes(actor.athleteId) ||
    (actor.role !== "athlete" && actor.role !== "guardian")
  ) {
    return {
      ok: false,
      reason: "permission_absent",
      detail: "this family only",
    };
  }

  const consent = consentStanding(consentFor(state, actor.athleteId));
  const records = state.records
    .filter(
      (record) =>
        record.athleteId === actor.athleteId && record.removedAt === null,
    )
    .map((record) => projectRecord(record, now));
  const nextAction = portfolioNextAction({ consent, records });
  const familyWriter = actor.role === "athlete" || actor.role === "guardian";
  return {
    ok: true,
    projection: {
      athleteId: actor.athleteId,
      consent,
      records,
      nextAction,
      canSave: familyWriter && consent === "current",
      canImport: familyWriter && consent === "current",
      canRemove: familyWriter,
    },
  };
}
