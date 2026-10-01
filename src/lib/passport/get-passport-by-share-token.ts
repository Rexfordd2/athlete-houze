import { and, desc, eq, isNull } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  athletePassports,
  passportProofCards,
  passportShareLinks,
} from "@/db/schema";
import {
  athleteGraphAttributeDefinitions,
  athleteObservations,
} from "@/db/schema/athlete-graph";
import {
  parseApprovedShareScope,
  proofCardsForPublicShare,
} from "./approved-share-scope";
import { sanitizePassportLanguage } from "./sanitize-passport-language";
import type { PublicPassportView } from "./types";

export interface ShareTokenResult {
  found: boolean;
  passport?: PublicPassportView;
  audience?: string;
}

export async function getPassportByShareToken(
  db: DbClient,
  token: string,
  options: { incrementAccess?: boolean } = {},
): Promise<ShareTokenResult> {
  const [link] = await db
    .select()
    .from(passportShareLinks)
    .where(eq(passportShareLinks.shareToken, token))
    .limit(1);

  if (!link) {
    return { found: false };
  }

  if (link.status !== "active") {
    return { found: false };
  }

  if (link.expiresAt && link.expiresAt < new Date()) {
    return { found: false };
  }

  const [passport] = await db
    .select()
    .from(athletePassports)
    .where(eq(athletePassports.id, link.passportId))
    .limit(1);

  if (!passport || passport.status !== "published") {
    return { found: false };
  }

  const liveProofCards = await db
    .select()
    .from(passportProofCards)
    .where(eq(passportProofCards.passportId, passport.id));
  /**
   * Proof cards are the reviewed snapshot (`approvedShareScope`). A missing
   * or unparsable scope authorizes no coach-visible proof — live
   * approvalStatus cannot reconstruct the prior blanket-approval exception.
   *
   * `publicEvidence` is a separate live set: current Athlete Graph
   * observations whose visibility is already `share_safe_passport`. Those
   * rows are not frozen by the proof-card snapshot and can change without
   * a new review.
   */
  const proofCards = proofCardsForPublicShare(
    liveProofCards,
    parseApprovedShareScope(passport.metadata),
  );

  const coachFacing =
    link.audience === "coach" || link.audience === "recruiter";
  const publicEvidence = coachFacing
    ? await db
        .select({
          id: athleteObservations.id,
          label: athleteGraphAttributeDefinitions.label,
          valueNumber: athleteObservations.valueNumber,
          valueText: athleteObservations.valueText,
          unit: athleteObservations.unit,
          observedAt: athleteObservations.observedAt,
          source: athleteObservations.source,
        })
        .from(athleteObservations)
        .innerJoin(
          athleteGraphAttributeDefinitions,
          eq(
            athleteObservations.attributeDefinitionId,
            athleteGraphAttributeDefinitions.id,
          ),
        )
        .where(
          and(
            eq(athleteObservations.athleteId, passport.athleteId),
            eq(athleteObservations.visibility, "share_safe_passport"),
            isNull(athleteObservations.archivedAt),
          ),
        )
        .orderBy(desc(athleteObservations.observedAt))
        .limit(20)
    : [];

  const safeCards = proofCards.map((card) => {
    const { text: safeTitle } = sanitizePassportLanguage(card.title);
    const { text: safeSummary } = sanitizePassportLanguage(card.summary);
    return {
      id: card.id,
      proofType: card.proofType,
      title: safeTitle,
      summary: safeSummary,
      metricLabel: card.metricLabel,
      metricValue: card.metricValue,
      evidenceUrl: card.evidenceUrl,
      confidenceScore: card.confidenceScore,
      createdAt: card.createdAt,
    };
  });

  if (options.incrementAccess) {
    await db
      .update(passportShareLinks)
      .set({
        accessCount: link.accessCount + 1,
        lastAccessedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(passportShareLinks.id, link.id));
  }

  const { text: safeHeadline } = sanitizePassportLanguage(passport.headline ?? "");
  const { text: safeBio } = sanitizePassportLanguage(passport.bio ?? "");
  const { text: safeStory } = sanitizePassportLanguage(passport.athleteStory ?? "");
  const { text: safeRecruiting } = sanitizePassportLanguage(
    passport.recruitingFitSummary ?? "",
  );
  const { text: safeSponsor } = sanitizePassportLanguage(
    passport.sponsorFitSummary ?? "",
  );

  return {
    found: true,
    audience: link.audience,
    passport: {
      displayName: passport.displayName,
      headline: safeHeadline || null,
      sport: passport.sport,
      primaryPosition: passport.primaryPosition,
      graduationYear: passport.graduationYear,
      schoolName: passport.schoolName,
      bio: safeBio || null,
      athleteStory: safeStory || null,
      strengths: passport.strengths,
      developmentFocus: passport.developmentFocus,
      brandLane: passport.brandLane,
      recruitingFitSummary: safeRecruiting || null,
      sponsorFitSummary: safeSponsor || null,
      readinessScore: passport.readinessScore,
      proofCards: safeCards,
      publicEvidence: publicEvidence
        .map((row) => {
          const value =
            row.valueNumber != null
              ? String(row.valueNumber)
              : row.valueText?.trim() || null;
          if (!value) return null;
          const verificationLabel =
            row.source === "imported"
              ? "Imported — source attested"
              : row.source === "operator" || row.source === "trainer" || row.source === "coach"
                ? "Source attested"
                : "Self-reported";
          return {
            id: row.id,
            label: row.label,
            value,
            unit: row.unit,
            observedOn: row.observedAt.toISOString().slice(0, 10),
            verificationLabel,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null),
    },
  };
}
