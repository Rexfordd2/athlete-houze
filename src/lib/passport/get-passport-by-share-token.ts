import { and, eq, inArray } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  athletePassports,
  passportProofCards,
  passportShareLinks,
} from "@/db/schema";
import { sanitizePassportLanguage } from "./sanitize-passport-language";
import type { PublicPassportView } from "./types";

export interface ShareTokenResult {
  found: boolean;
  passport?: PublicPassportView;
  audience?: string;
}

const SHARE_SAFE_VISIBILITIES = ["private_share", "public_demo"] as const;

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

  const proofCards = await db
    .select()
    .from(passportProofCards)
    .where(
      and(
        eq(passportProofCards.passportId, passport.id),
        eq(passportProofCards.approvalStatus, "approved"),
        inArray(passportProofCards.visibility, [...SHARE_SAFE_VISIBILITIES]),
      ),
    );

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
    },
  };
}
