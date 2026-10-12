/**
 * Loopback and deployed storage for portfolio links.
 *
 * A missing table returns null so Home keeps working before migration 0040
 * is applied. This module never requests a provider URL.
 */
import "server-only";

import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  athletePortfolioConsents,
  athletePortfolioLinks,
} from "@/db/schema";
import { projectPortfolioLinks } from "./project";
import { IMPORTED_FACT_VERIFICATION } from "./statements";
import { consentFor } from "./store";
import type {
  ImportedPortfolioFact,
  PortfolioActor,
  PortfolioConsent,
  PortfolioLinkRecord,
  PortfolioLinkState,
  PortfolioProjection,
} from "./types";

function iso(value: Date | null | undefined): string | null {
  if (!value) return null;
  return value.toISOString();
}

function asDate(value: string | null): Date | null {
  if (!value) return null;
  return new Date(value);
}

export async function loadPortfolioState(
  athleteId: string,
): Promise<PortfolioLinkState> {
  const db = getDb();
  const [consentRow] = await db
    .select()
    .from(athletePortfolioConsents)
    .where(eq(athletePortfolioConsents.athleteId, athleteId))
    .limit(1);
  const linkRows = await db
    .select()
    .from(athletePortfolioLinks)
    .where(eq(athletePortfolioLinks.athleteId, athleteId));

  const consents: PortfolioConsent[] = [];
  if (consentRow) {
    const role = consentRow.grantedByRole;
    consents.push({
      athleteId,
      grantedAt: iso(consentRow.grantedAt),
      grantedByUserId: consentRow.grantedByUserId,
      grantedByRole: role === "athlete" || role === "guardian" ? role : null,
      revokedAt: iso(consentRow.revokedAt),
    });
  }

  const records: PortfolioLinkRecord[] = linkRows.map((row) => {
    const importFact: ImportedPortfolioFact | null =
      row.importStatement &&
      row.importCapturedAt &&
      row.importSuppliedByUserId &&
      (row.importSuppliedByRole === "athlete" ||
        row.importSuppliedByRole === "guardian") &&
      row.importRecheckBy &&
      row.importExpiresAt
        ? {
            statement: row.importStatement,
            capturedAt: row.importCapturedAt.toISOString(),
            suppliedByUserId: row.importSuppliedByUserId,
            suppliedByRole: row.importSuppliedByRole,
            verified: "athlete_typed_this_label",
            verifiedExplanation: IMPORTED_FACT_VERIFICATION,
            recheckBy: row.importRecheckBy.toISOString(),
            expiresAt: row.importExpiresAt.toISOString(),
          }
        : null;
    const role = row.suppliedByRole === "guardian" ? "guardian" : "athlete";
    return {
      id: row.id,
      athleteId: row.athleteId,
      provider: row.provider === "sportsrecruits" ? "sportsrecruits" : "hudl",
      relationship:
        row.relationship === "athlete_authorized_imported_evidence"
          ? "athlete_authorized_imported_evidence"
          : "external_link_only",
      canonicalUrl: row.canonicalUrl,
      embedUrl: row.embedUrl,
      capturedAt: row.capturedAt.toISOString(),
      suppliedByUserId: row.suppliedByUserId,
      suppliedByRole: role,
      recheckBy: row.recheckBy.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      brokenAt: iso(row.brokenAt),
      removedAt: null,
      importFact,
    };
  });

  return { consents, records };
}

export async function savePortfolioState(
  athleteId: string,
  state: PortfolioLinkState,
): Promise<void> {
  const db = getDb();
  const consent = consentFor(state, athleteId);
  const records = state.records.filter(
    (record) => record.athleteId === athleteId && record.removedAt === null,
  );
  await db.transaction(async (tx) => {
    await tx
      .delete(athletePortfolioLinks)
      .where(eq(athletePortfolioLinks.athleteId, athleteId));
    await tx
      .delete(athletePortfolioConsents)
      .where(eq(athletePortfolioConsents.athleteId, athleteId));
    if (consent) {
      await tx.insert(athletePortfolioConsents).values({
        athleteId,
        grantedAt: asDate(consent.grantedAt),
        grantedByUserId: consent.grantedByUserId,
        grantedByRole: consent.grantedByRole,
        revokedAt: asDate(consent.revokedAt),
        updatedAt: new Date(),
      });
    }
    if (records.length > 0) {
      await tx.insert(athletePortfolioLinks).values(
        records.map((record) => ({
          id: record.id,
          athleteId: record.athleteId,
          provider: record.provider,
          relationship: record.relationship,
          canonicalUrl: record.canonicalUrl,
          embedUrl: record.embedUrl,
          capturedAt: new Date(record.capturedAt),
          suppliedByUserId: record.suppliedByUserId,
          suppliedByRole: record.suppliedByRole,
          recheckBy: new Date(record.recheckBy),
          expiresAt: new Date(record.expiresAt),
          brokenAt: asDate(record.brokenAt),
          importStatement: record.importFact?.statement ?? null,
          importCapturedAt: asDate(record.importFact?.capturedAt ?? null),
          importSuppliedByUserId: record.importFact?.suppliedByUserId ?? null,
          importSuppliedByRole: record.importFact?.suppliedByRole ?? null,
          importRecheckBy: asDate(record.importFact?.recheckBy ?? null),
          importExpiresAt: asDate(record.importFact?.expiresAt ?? null),
          updatedAt: new Date(),
        })),
      );
    }
  });
}

function actorForRelationship(input: {
  athleteId: string;
  userId: string;
  relationshipType: string;
}): PortfolioActor | null {
  const role =
    input.relationshipType === "athlete_self"
      ? "athlete"
      : input.relationshipType === "guardian"
        ? "guardian"
        : null;
  if (!role) return null;
  return {
    userId: input.userId,
    role,
    athleteId: input.athleteId,
    authorizedAthleteIds: [input.athleteId],
  };
}

/**
 * Home read. Returns null when the table is missing or the viewer is not
 * the athlete or guardian, so a coach does not learn that links exist.
 */
export async function loadPortfolioLinksForAccess(input: {
  athleteId: string;
  userId: string;
  relationshipType: string;
  now?: Date;
}): Promise<PortfolioProjection | null> {
  const actor = actorForRelationship(input);
  if (!actor) return null;
  try {
    const state = await loadPortfolioState(input.athleteId);
    const projected = projectPortfolioLinks(
      state,
      actor,
      input.now ?? new Date(),
    );
    if (!projected.ok) return null;
    return projected.projection;
  } catch {
    return null;
  }
}
