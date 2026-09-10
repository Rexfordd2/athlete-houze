"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { redactProductionError } from "@/lib/dev/mvp-guards";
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
  resolveShareExpiresAt,
  reviewerFromActor,
  refreshPassportReadiness,
  isPassportPublicationEligibilityError,
} from "@/lib/passport";
import {
  authorizePassportReview,
  authorizePassportWrite,
  authorizeShareLinkWrite,
  passportActorFromAccess,
  requirePassportForAthlete,
  requirePassportWriteAccess,
} from "@/lib/passport/authorize-passport-entity";
import { checkRateLimit } from "@/lib/security/rate-limit";

/*
 * Every action below resolves the caller's real relationship to the athlete
 * before touching the passport. Ids arriving from the client are re-resolved
 * server-side, so neither a passport id nor a share-link id can stand in for
 * ownership, and no athlete-id allowlist is consulted.
 */

function revalidatePassportSurfaces() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/passport");
}

export async function generatePassportDraftAction(
  athleteId: string,
  options?: { forceRegenerate?: boolean },
) {
  try {
    const access = await requirePassportWriteAccess(athleteId);
    const result = await generateAthletePassport(db, {
      athleteId,
      forceRegenerate: options?.forceRegenerate,
      actor: passportActorFromAccess(access, athleteId),
    });
    revalidatePassportSurfaces();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Passport generation failed"),
    };
  }
}

export async function generateProofCardsAction(
  athleteId: string,
  passportId?: string,
) {
  try {
    const access = await requirePassportWriteAccess(athleteId);
    if (passportId) {
      await requirePassportForAthlete(passportId, athleteId);
    }
    const result = await createPassportProofCards(db, {
      athleteId,
      passportId,
      actor: passportActorFromAccess(access, athleteId),
    });
    revalidatePassportSurfaces();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Proof card generation failed"),
    };
  }
}

export async function generateAssessmentReportAction(
  athleteId: string,
  passportId?: string,
) {
  try {
    const access = await requirePassportWriteAccess(athleteId);
    if (passportId) {
      await requirePassportForAthlete(passportId, athleteId);
    }
    const result = await generateAssessmentReport(db, {
      athleteId,
      passportId,
      actor: passportActorFromAccess(access, athleteId),
    });
    revalidatePassportSurfaces();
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
    const { passport, actor } = await authorizePassportWrite(passportId);
    const result = await submitPassportForReview(db, {
      passportId,
      athleteId: passport.athleteId,
      actor,
    });
    revalidatePassportSurfaces();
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
    // Reviewer authority is distinct from the athlete — no self-approval.
    const { actor } = await authorizePassportReview(passportId);
    const result = await approvePassport(db, passportId, reviewerFromActor(actor));
    revalidatePassportSurfaces();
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
    const trimmed = reason?.trim() ?? "";
    if (!trimmed) {
      return { success: false as const, error: "A rejection reason is required" };
    }
    const { actor } = await authorizePassportReview(passportId);
    const result = await rejectPassport(
      db,
      passportId,
      trimmed,
      reviewerFromActor(actor),
    );
    revalidatePassportSurfaces();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Reject passport failed"),
    };
  }
}

export async function refreshPassportReadinessAction(athleteId: string) {
  try {
    const access = await requirePassportWriteAccess(athleteId);
    const result = await refreshPassportReadiness(db, {
      athleteId,
      actor: passportActorFromAccess(access, athleteId),
    });
    revalidatePassportSurfaces();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Readiness refresh failed"),
    };
  }
}

export async function publishPassportAction(
  passportId: string,
  options?: { expectedUpdatedAt?: string | null },
) {
  try {
    const { passport, actor } = await authorizePassportWrite(passportId);
    const result = await publishAthletePassport(db, {
      athleteId: passport.athleteId,
      passportId,
      actor,
      expectedUpdatedAt: options?.expectedUpdatedAt ?? passport.updatedAt,
    });
    revalidatePassportSurfaces();
    return { success: true as const, ...result };
  } catch (err) {
    if (isPassportPublicationEligibilityError(err)) {
      return {
        success: false as const,
        error: err.message,
        code: err.code,
        eligibility: err.eligibility,
      };
    }
    return {
      success: false as const,
      error: redactProductionError(err, "Publish passport failed"),
    };
  }
}

export async function createPassportShareLinkAction(
  passportId: string,
  audience: "parent" | "coach" | "recruiter" | "sponsor" | "operator" | "demo",
  options?: { expiresInDays?: number | null; expiresAt?: string | null },
) {
  try {
    const limited = checkRateLimit("passport:share-create", {
      limit: 20,
      windowMs: 60_000,
    });
    if (!limited.ok) {
      return { success: false as const, error: "Too many requests" };
    }
    const { passport, actor } = await authorizePassportWrite(passportId);
    const expiresAt = resolveShareExpiresAt({
      expiresAt: options?.expiresAt,
      expiresInDays: options?.expiresInDays,
    });
    const result = await createPassportShareLink(db, {
      athleteId: passport.athleteId,
      passportId,
      audience,
      expiresAt,
      actor,
    });
    revalidatePassportSurfaces();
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
    const limited = checkRateLimit("passport:share-revoke", {
      limit: 30,
      windowMs: 60_000,
    });
    if (!limited.ok) {
      return { success: false as const, error: "Too many requests" };
    }
    const { shareLink, actor } = await authorizeShareLinkWrite(shareLinkId);
    const result = await revokePassportShareLink(db, {
      athleteId: shareLink.athleteId,
      shareLinkId,
      actor,
    });
    revalidatePassportSurfaces();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Revoke share link failed"),
    };
  }
}
