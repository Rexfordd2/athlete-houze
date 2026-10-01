import "server-only";

import { and, eq } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { consentRecords } from "@/db/schema";
import { deriveAgeBand, isYouthAthlete } from "@/lib/progressive-profile/age-band";

/**
 * Youth status for the Parent/Coach Board.
 *
 * Youth handling changes what a parent is asked for, so it is read from the
 * consent and classification records that already exist rather than assumed.
 * The source is reported alongside the value so the board can say why it is
 * treating an athlete as youth.
 */
export type YouthStatusSource =
  | "consent_record"
  | "setup_classification"
  | "grad_year"
  | "adult_classification";

export interface YouthStatus {
  isYouth: boolean;
  source: YouthStatusSource;
  explanation: string;
}

export async function deriveYouthStatus(
  db: DbExecutor,
  input: {
    athleteId: string;
    classification: string;
    gradYear: number;
    now?: Date;
  },
): Promise<YouthStatus> {
  const [consent] = await db
    .select({ id: consentRecords.id })
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.athleteId, input.athleteId),
        eq(consentRecords.youthPath, true),
      ),
    )
    .limit(1);

  if (consent) {
    return {
      isYouth: true,
      source: "consent_record",
      explanation:
        "A saved consent record for this athlete used the youth path with guardian acknowledgment.",
    };
  }

  if (input.classification === "high_school") {
    return {
      isYouth: true,
      source: "setup_classification",
      explanation: "Setup classified this athlete as high school.",
    };
  }

  const level = input.classification === "high_school" ? "high_school" : "college";
  const ageBand = deriveAgeBand(level, input.gradYear, input.now);
  if (isYouthAthlete(ageBand, level)) {
    return {
      isYouth: true,
      source: "grad_year",
      explanation: `Grad year ${input.gradYear} places this athlete in the ${ageBand.replaceAll("_", " ")} band.`,
    };
  }

  return {
    isYouth: false,
    source: "adult_classification",
    explanation: "Setup classified this athlete as adult.",
  };
}
