"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import {
  assertDemoMutationAllowed,
  redactProductionError,
} from "@/lib/dev/mvp-guards";
import {
  computeGtmProofMetrics,
  createGtmContact,
  createOutreachDraft,
  createPilotCommitment,
  generateOutreachDrafts,
  recordCustomerDiscoveryInterview,
  seedDemoGtmProof,
  updatePilotCommitment,
  upsertPartnerPipelineRecord,
} from "@/lib/gtm-proof";
import type {
  CommitmentEvidenceType,
  DiscoveryInterviewSegment,
  GtmContactStatus,
  GtmContactType,
  GtmRelationshipStrength,
  OutreachAudience,
  OutreachChannel,
  OutreachDraftType,
  PartnerPipelineStage,
  PartnerPriority,
  PartnerType,
  PilotCommitmentStatus,
  PilotCommitmentType,
} from "@/lib/gtm-proof";

function revalidateGtmProof() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/gtm-proof");
}

export async function seedDemoGtmProofAction() {
  try {
    assertDemoMutationAllowed();
    const result = await seedDemoGtmProof(db);
    revalidateGtmProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Demo GTM proof seed failed"),
    };
  }
}

export async function createGtmContactAction(input: {
  contactType: GtmContactType;
  displayName?: string;
  organizationName?: string;
  roleTitle?: string;
  email?: string;
  phone?: string;
  location?: string;
  source?: string;
  status?: GtmContactStatus;
  relationshipStrength?: GtmRelationshipStrength;
  notes?: string;
}) {
  try {
    assertDemoMutationAllowed();
    if (!input.displayName?.trim() && !input.email?.trim() && !input.phone?.trim()) {
      return {
        success: false as const,
        error: "Contact requires displayName or email/phone",
      };
    }
    const result = await createGtmContact(db, input);
    revalidateGtmProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "GTM contact creation failed"),
    };
  }
}

export async function recordCustomerDiscoveryInterviewAction(input: {
  contactId?: string | null;
  segment: DiscoveryInterviewSegment;
  interviewDate?: string | null;
  status?: "scheduled" | "completed" | "cancelled" | "no_show" | "archived";
  painScore?: number | null;
  willingnessToPayScore?: number | null;
  urgencyScore?: number | null;
  trustScore?: number | null;
  summary?: string | null;
  keyPains?: string[];
  objections?: string[];
  requestedFeatures?: string[];
  quotedLanguage?: string | null;
  followUpNeeded?: boolean;
}) {
  try {
    assertDemoMutationAllowed();
    const scores = [
      input.painScore,
      input.willingnessToPayScore,
      input.urgencyScore,
      input.trustScore,
    ];
    for (const score of scores) {
      if (score != null && (score < 1 || score > 5)) {
        return {
          success: false as const,
          error: "Scores must be between 1 and 5",
        };
      }
    }
    const result = await recordCustomerDiscoveryInterview(db, input);
    revalidateGtmProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Interview recording failed"),
    };
  }
}

export async function upsertPartnerPipelineRecordAction(input: {
  partnerType: PartnerType;
  name: string;
  primaryContactId?: string | null;
  stage?: PartnerPipelineStage;
  priority?: PartnerPriority;
  estimatedValueCents?: number | null;
  probability?: number | null;
  targetCloseDate?: string | null;
  notes?: string | null;
  nextStep?: string | null;
}) {
  try {
    assertDemoMutationAllowed();
    if (
      input.probability != null &&
      (input.probability < 0 || input.probability > 100)
    ) {
      return {
        success: false as const,
        error: "probability must be between 0 and 100",
      };
    }
    const result = await upsertPartnerPipelineRecord(db, input);
    revalidateGtmProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Partner pipeline upsert failed"),
    };
  }
}

export async function createPilotCommitmentAction(input: {
  commitmentType: PilotCommitmentType;
  contactId?: string | null;
  partnerId?: string | null;
  cohortId?: string | null;
  athleteId?: string | null;
  packageId?: string | null;
  status?: PilotCommitmentStatus;
  amountCents?: number | null;
  isRevenueConfirmed?: boolean;
  evidenceType?: CommitmentEvidenceType;
  evidenceSummary?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  notes?: string | null;
}) {
  try {
    assertDemoMutationAllowed();
    if (input.isRevenueConfirmed) {
      if (!input.evidenceType || input.evidenceType === "none") {
        return {
          success: false as const,
          error: "Confirmed revenue requires evidence",
        };
      }
      if (!input.amountCents || input.amountCents <= 0) {
        return {
          success: false as const,
          error: "Confirmed revenue requires positive amount",
        };
      }
    }
    const result = await createPilotCommitment(db, input);
    revalidateGtmProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Commitment creation failed"),
    };
  }
}

export async function updatePilotCommitmentAction(input: {
  commitmentId: string;
  status?: PilotCommitmentStatus;
  amountCents?: number | null;
  isRevenueConfirmed?: boolean;
  evidenceType?: CommitmentEvidenceType;
  evidenceSummary?: string | null;
  notes?: string | null;
}) {
  try {
    assertDemoMutationAllowed();
    if (input.isRevenueConfirmed) {
      if (!input.evidenceType || input.evidenceType === "none") {
        return {
          success: false as const,
          error: "Confirmed revenue requires evidence",
        };
      }
      if (!input.amountCents || input.amountCents <= 0) {
        return {
          success: false as const,
          error: "Confirmed revenue requires positive amount",
        };
      }
    }
    const result = await updatePilotCommitment(db, input);
    revalidateGtmProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Commitment update failed"),
    };
  }
}

export async function createOutreachDraftAction(input: {
  contactId?: string | null;
  partnerId?: string | null;
  audience: OutreachAudience;
  draftType: OutreachDraftType;
  channel: OutreachChannel;
  title: string;
  body: string;
}) {
  try {
    assertDemoMutationAllowed();
    const result = await createOutreachDraft(db, input);
    revalidateGtmProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Outreach draft creation failed"),
    };
  }
}

export async function generateOutreachDraftsAction(input?: {
  targetType?: "contact" | "partner" | "all";
  targetId?: string;
}) {
  try {
    assertDemoMutationAllowed();
    const result = await generateOutreachDrafts(db, {
      targetType: input?.targetType ?? "all",
      targetId: input?.targetId,
    });
    revalidateGtmProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Outreach draft generation failed"),
    };
  }
}

export async function computeGtmProofMetricsAction(input?: {
  cohortId?: string | null;
  metricDate?: string;
}) {
  try {
    assertDemoMutationAllowed();
    const result = await computeGtmProofMetrics(db, input ?? {});
    revalidateGtmProof();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "GTM metrics computation failed"),
    };
  }
}
