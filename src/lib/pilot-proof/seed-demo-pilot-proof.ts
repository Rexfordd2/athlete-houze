import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  athleteAssessmentReports,
  athletePassports,
  passportShareLinks,
} from "@/db/schema";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { computePilotProofMetrics } from "./compute-pilot-proof-metrics";
import { createAssessmentEvent } from "./create-assessment-event";
import { createFoundingAthletePackage } from "./create-founding-athlete-package";
import { createPilotCohort } from "./create-pilot-cohort";
import { enrollAthleteInCohort } from "./enroll-athlete-in-cohort";
import { generateSponsorReadinessRecord } from "./generate-sponsor-readiness-record";
import { registerAthleteForAssessmentEvent } from "./register-athlete-for-assessment-event";
import { updateFoundingAthletePackage } from "./update-founding-athlete-package";
import {
  DEMO_COHORT_KEY,
  DEMO_EVENT_KEY,
  type SeedDemoPilotProofResult,
} from "./types";

export async function seedDemoPilotProof(
  db: DbClient,
): Promise<SeedDemoPilotProofResult> {
  assertDemoMutationAllowed();

  const cohortResult = await createPilotCohort(db, {
    name: "Founding Athlete Demo Cohort",
    cohortKey: DEMO_COHORT_KEY,
    description: "Demo launch cohort for founding athlete wedge proof",
    targetAthleteCount: 25,
  });

  const enrollment = await enrollAthleteInCohort(db, {
    athleteId: DEMO_ATHLETE_ID,
    cohortId: cohortResult.cohortId,
    status: "enrolled",
    source: "demo-seed",
  });

  const eventResult = await createAssessmentEvent(db, {
    cohortId: cohortResult.cohortId,
    eventKey: DEMO_EVENT_KEY,
    title: "Founding Athlete Assessment Day 1",
    description: "Demo assessment event for founding athlete passport wedge",
    location: "Orange County, CA",
    offerName: "Founding Athlete Passport",
    offerPriceCents: 29900,
    targetAthleteCount: 25,
  });

  const registration = await registerAthleteForAssessmentEvent(db, {
    eventId: eventResult.eventId,
    athleteId: DEMO_ATHLETE_ID,
    status: "registered",
    source: "demo-seed",
  });

  const packageResult = await createFoundingAthletePackage(db, {
    athleteId: DEMO_ATHLETE_ID,
    cohortId: cohortResult.cohortId,
    eventId: eventResult.eventId,
  });

  const [passport] = await db
    .select()
    .from(athletePassports)
    .where(eq(athletePassports.athleteId, DEMO_ATHLETE_ID))
    .limit(1);

  let sponsorReadinessId: string | null = null;

  if (passport) {
    const [report] = await db
      .select()
      .from(athleteAssessmentReports)
      .where(eq(athleteAssessmentReports.passportId, passport.id))
      .limit(1);

    const [shareLink] = await db
      .select()
      .from(passportShareLinks)
      .where(eq(passportShareLinks.passportId, passport.id))
      .limit(1);

    const completedDeliverables: string[] = ["athlete passport"];
    if (report) completedDeliverables.push("assessment report");
    if (shareLink) completedDeliverables.push("private share link");

    await updateFoundingAthletePackage(db, {
      packageId: packageResult.packageId,
      passportId: passport.id,
      assessmentReportId: report?.id,
      shareLinkId: shareLink?.id,
      completedDeliverables,
      status: passport.status === "published" ? "active" : "interested",
    });

    const sponsorResult = await generateSponsorReadinessRecord(db, {
      athleteId: DEMO_ATHLETE_ID,
      passportId: passport.id,
    });
    sponsorReadinessId = sponsorResult.recordId;
  }

  const metrics = await computePilotProofMetrics(db, {
    cohortId: cohortResult.cohortId,
  });

  const created =
    cohortResult.created ||
    enrollment.created ||
    eventResult.created ||
    registration.created ||
    packageResult.created ||
    metrics.created;

  return {
    cohortId: cohortResult.cohortId,
    eventId: eventResult.eventId,
    enrollmentId: enrollment.enrollmentId,
    registrationId: registration.registrationId,
    packageId: packageResult.packageId,
    sponsorReadinessId,
    metricsId: metrics.metricsId,
    created,
  };
}
