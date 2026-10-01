"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import {
  assertDemoMutationAllowed,
  redactProductionError,
} from "@/lib/dev/mvp-guards";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  computePilotProofMetrics,
  createAssessmentEvent,
  createFoundingAthletePackage,
  createPilotCohort,
  enrollAthleteInCohort,
  generateSponsorReadinessRecord,
  hasStableProspectRegistrationInput,
  registerAthleteForAssessmentEvent,
  seedDemoPilotProof,
  updateFoundingAthletePackage,
} from "@/lib/pilot-proof";

function revalidatePilotProof() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/pilot-proof");
}

export async function seedDemoPilotProofAction() {
  try {
    assertDemoMutationAllowed();
    const result = await seedDemoPilotProof(db);
    revalidatePilotProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Demo pilot proof seed failed"),
    };
  }
}

export async function createPilotCohortAction(input: {
  name: string;
  cohortKey: string;
  description?: string;
  targetAthleteCount?: number;
  startDate?: string;
  endDate?: string;
}) {
  try {
    assertDemoMutationAllowed();
    const result = await createPilotCohort(db, input);
    revalidatePilotProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Pilot cohort creation failed"),
    };
  }
}

export async function createAssessmentEventAction(input: {
  cohortId?: string;
  eventKey: string;
  title: string;
  description?: string;
  location?: string;
  eventDate?: string;
  offerName?: string;
  offerPriceCents?: number;
  targetAthleteCount?: number;
}) {
  try {
    assertDemoMutationAllowed();
    const result = await createAssessmentEvent(db, input);
    revalidatePilotProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Assessment event creation failed"),
    };
  }
}

export async function enrollAthleteInCohortAction(input: {
  athleteId: string;
  cohortId: string;
  status?: "invited" | "interested" | "enrolled" | "active" | "completed" | "dropped";
  source?: string;
}) {
  try {
    assertDemoMutationAllowed();
    const result = await enrollAthleteInCohort(db, input);
    revalidatePilotProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Athlete enrollment failed"),
    };
  }
}

export async function registerAthleteForAssessmentEventAction(input: {
  eventId: string;
  athleteId?: string;
  prospectInfo?: {
    prospectName?: string;
    prospectEmail?: string;
    prospectPhone?: string;
    parentName?: string;
    parentEmail?: string;
    sport?: string;
    graduationYear?: string;
  };
  status?: "interested" | "registered" | "attended" | "completed" | "no_show" | "cancelled";
  source?: string;
}) {
  try {
    assertDemoMutationAllowed();
    if (!hasStableProspectRegistrationInput(input)) {
      return {
        success: false as const,
        error:
          "Prospect registration requires email, phone, or name with sport and graduation year",
      };
    }
    const result = await registerAthleteForAssessmentEvent(db, input);
    revalidatePilotProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Event registration failed"),
    };
  }
}

export async function createFoundingAthletePackageAction(input?: {
  athleteId?: string;
  cohortId?: string;
  eventId?: string;
  packageKey?: string;
  packageName?: string;
  priceCents?: number;
}) {
  try {
    assertDemoMutationAllowed();
    const result = await createFoundingAthletePackage(db, {
      athleteId: input?.athleteId ?? DEMO_ATHLETE_ID,
      cohortId: input?.cohortId,
      eventId: input?.eventId,
      packageKey: input?.packageKey,
      packageName: input?.packageName,
      priceCents: input?.priceCents,
    });
    revalidatePilotProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Founding package creation failed"),
    };
  }
}

export async function updateFoundingAthletePackageAction(input: {
  packageId: string;
  status?: "offered" | "interested" | "reserved" | "active" | "completed" | "cancelled";
  paymentStatus?: "not_collected" | "deposit_recorded" | "paid_offline" | "comped" | "refunded";
  depositAmountCents?: number;
  offlinePaymentNote?: string;
  completedDeliverables?: string[];
}) {
  try {
    assertDemoMutationAllowed();
    const result = await updateFoundingAthletePackage(db, input);
    revalidatePilotProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Package update failed"),
    };
  }
}

export async function generateSponsorReadinessRecordAction(
  athleteId = DEMO_ATHLETE_ID,
  passportId?: string,
) {
  try {
    assertDemoMutationAllowed();
    const result = await generateSponsorReadinessRecord(db, {
      athleteId,
      passportId,
    });
    revalidatePilotProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Sponsor readiness generation failed"),
    };
  }
}

export async function computePilotProofMetricsAction(cohortId?: string) {
  try {
    assertDemoMutationAllowed();
    const result = await computePilotProofMetrics(db, { cohortId });
    revalidatePilotProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Metrics computation failed"),
    };
  }
}
