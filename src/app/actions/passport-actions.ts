"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { athletePassports, passportShareLinks } from "@/db/schema";
import {
  assertAthleteIdAllowed,
  assertDemoMutationAllowed,
  redactProductionError,
} from "@/lib/dev/mvp-guards";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  generateAthletePassport,
  createPassportProofCards,
  generateAssessmentReport,
  submitPassportForReview,
  approvePassport,
  rejectPassport,
  publishAthletePassport,
  createPassportShareLink,
  revokePassportShareLink,
} from "@/lib/passport";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function generatePassportDraftAction(athleteId = DEMO_ATHLETE_ID) {
  try {
    assertDemoMutationAllowed();
    assertAthleteIdAllowed(athleteId);
    const result = await generateAthletePassport(db, { athleteId });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/passport");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Passport generation failed"),
    };
  }
}

export async function generateProofCardsAction(
  athleteId = DEMO_ATHLETE_ID,
  passportId?: string,
) {
  try {
    assertDemoMutationAllowed();
    const result = await createPassportProofCards(db, { athleteId, passportId });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/passport");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Proof card generation failed"),
    };
  }
}

export async function generateAssessmentReportAction(
  athleteId = DEMO_ATHLETE_ID,
  passportId?: string,
) {
  try {
    assertDemoMutationAllowed();
    const result = await generateAssessmentReport(db, { athleteId, passportId });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/passport");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Assessment report generation failed"),
    };
  }
}

export async function submitPassportForReviewAction(passportId: string) {
  try {
    assertDemoMutationAllowed();
    const [passport] = await db
      .select()
      .from(athletePassports)
      .where(eq(athletePassports.id, passportId))
      .limit(1);
    if (!passport) throw new Error("Passport not found");
    const result = await submitPassportForReview(db, {
      passportId,
      athleteId: passport.athleteId,
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/passport");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Submit for review failed"),
    };
  }
}

export async function approvePassportAction(passportId: string) {
  try {
    assertDemoMutationAllowed();
    const result = await approvePassport(db, passportId);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/passport");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Approve passport failed"),
    };
  }
}

export async function rejectPassportAction(passportId: string, reason: string) {
  try {
    assertDemoMutationAllowed();
    const result = await rejectPassport(db, passportId, reason);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/passport");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Reject passport failed"),
    };
  }
}

export async function publishPassportAction(passportId: string) {
  try {
    assertDemoMutationAllowed();
    const [passport] = await db
      .select()
      .from(athletePassports)
      .where(eq(athletePassports.id, passportId))
      .limit(1);
    if (!passport) throw new Error("Passport not found");
    const result = await publishAthletePassport(db, {
      athleteId: passport.athleteId,
      passportId,
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/passport");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Publish passport failed"),
    };
  }
}

export async function createPassportShareLinkAction(
  passportId: string,
  audience: "parent" | "coach" | "recruiter" | "sponsor" | "operator" | "demo" = "demo",
) {
  try {
    assertDemoMutationAllowed();
    const limited = checkRateLimit("passport:share-create", {
      limit: 20,
      windowMs: 60_000,
    });
    if (!limited.ok) {
      return { success: false as const, error: "Too many requests" };
    }
    const [passport] = await db
      .select()
      .from(athletePassports)
      .where(eq(athletePassports.id, passportId))
      .limit(1);
    if (!passport) throw new Error("Passport not found");
    assertAthleteIdAllowed(passport.athleteId);
    const result = await createPassportShareLink(db, {
      athleteId: passport.athleteId,
      passportId,
      audience,
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/passport");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Create share link failed"),
    };
  }
}

export async function revokePassportShareLinkAction(shareLinkId: string) {
  try {
    assertDemoMutationAllowed();
    const limited = checkRateLimit("passport:share-revoke", {
      limit: 30,
      windowMs: 60_000,
    });
    if (!limited.ok) {
      return { success: false as const, error: "Too many requests" };
    }
    const [link] = await db
      .select()
      .from(passportShareLinks)
      .where(eq(passportShareLinks.id, shareLinkId))
      .limit(1);
    if (!link) throw new Error("Share link not found");
    assertAthleteIdAllowed(link.athleteId);
    const result = await revokePassportShareLink(db, {
      athleteId: link.athleteId,
      shareLinkId,
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/passport");
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Revoke share link failed"),
    };
  }
}
