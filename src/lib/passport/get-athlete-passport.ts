import { desc, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  athleteAssessmentReports,
  athletePassports,
  passportProofCards,
  passportShareLinks,
} from "@/db/schema";
import { buildPassportContext } from "./build-passport-context";
import { computePassportReadiness } from "./compute-passport-readiness";
import { evaluatePublicationEligibility } from "./publication-eligibility";
import type { AthletePassportBundle } from "./types";

export async function getAthletePassport(
  db: DbClient,
  athleteId: string,
): Promise<AthletePassportBundle> {
  const [passport] = await db
    .select()
    .from(athletePassports)
    .where(eq(athletePassports.athleteId, athleteId))
    .limit(1);

  if (!passport) {
    /*
     * Readiness is still computed with no passport on file so the "create
     * draft" surface can name the fields that are actually missing instead of
     * asking for everything again. A context failure must not turn the empty
     * state into an error.
     */
    let readiness: AthletePassportBundle["readiness"] = null;
    try {
      readiness = computePassportReadiness(
        await buildPassportContext(db, athleteId),
      );
    } catch {
      readiness = null;
    }
    return {
      passport: null,
      proofCards: [],
      shareLinks: [],
      assessmentReport: null,
      readiness,
      storedReadinessScore: null,
      publicationEligibility: evaluatePublicationEligibility({
        athleteId,
        passport: null,
        readiness,
        ownedProofCards: [],
      }),
    };
  }

  const proofCards = await db
    .select()
    .from(passportProofCards)
    .where(eq(passportProofCards.passportId, passport.id))
    .orderBy(desc(passportProofCards.createdAt));

  const shareLinks = await db
    .select()
    .from(passportShareLinks)
    .where(eq(passportShareLinks.passportId, passport.id))
    .orderBy(desc(passportShareLinks.createdAt));

  const [assessmentReport] = await db
    .select()
    .from(athleteAssessmentReports)
    .where(eq(athleteAssessmentReports.passportId, passport.id))
    .orderBy(desc(athleteAssessmentReports.createdAt))
    .limit(1);

  const ctx = await buildPassportContext(db, athleteId);
  const readiness = computePassportReadiness(ctx);
  const ownedProofCards = proofCards.filter((card) => card.athleteId === athleteId);

  return {
    passport,
    proofCards,
    shareLinks,
    assessmentReport: assessmentReport ?? null,
    readiness,
    storedReadinessScore: passport.readinessScore,
    publicationEligibility: evaluatePublicationEligibility({
      athleteId,
      passport,
      readiness,
      ownedProofCards,
    }),
  };
}

export async function getPassportReadinessSummary(
  db: DbClient,
  athleteId: string,
): Promise<{ readinessScore: number; status: string } | null> {
  const [passport] = await db
    .select({
      readinessScore: athletePassports.readinessScore,
      status: athletePassports.status,
    })
    .from(athletePassports)
    .where(eq(athletePassports.athleteId, athleteId))
    .limit(1);

  if (!passport) return null;
  return {
    readinessScore: passport.readinessScore,
    status: passport.status,
  };
}
