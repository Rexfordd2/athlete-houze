import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";
import { requireStudioAuthor } from "@/lib/recruiting-board/message-studio/studio-auth";
import {
  approvedFactStringsFromAthlete,
  copiedOutcomeBlockedReason,
  validateMessageForCopy,
} from "@/lib/recruiting-board/message-studio/safety";
import {
  assertRecruitingBoardAthleteMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import {
  buildTargetMessageContext,
  missingAthleteFacts,
} from "@/lib/recruiting-board/message-studio/context";
import { loadAthleteMessageContext } from "@/lib/recruiting-board/message-studio/load-athlete-message-context";
import { resolveActionablePath } from "@/lib/recruiting-board/message-studio/actionable-path";
import { getRecruitingMessageStore } from "@/lib/recruiting-board/message-studio/get-message-store";
import {
  MessageConcurrencyError,
  MessageNotFoundError,
  MessageValidationError,
} from "@/lib/recruiting-board/message-studio/store.types";
import {
  createEmptyReviewChecklist,
  isMessageStatus,
  isReviewChecklistComplete,
  MESSAGE_STATUSES,
} from "@/lib/recruiting-board/message-studio/types";
import { isLiveAiConfigured } from "@/lib/recruiting-board/message-studio/ai-assist";
import { buildRecruitFitBrief } from "@/lib/recruiting-board/message-studio/fit-intelligence";
import { buildClaimLedger } from "@/lib/recruiting-board/message-studio/claim-ledger";
import {
  buildRecruiterQuickView,
  scoreMessageQuality,
} from "@/lib/recruiting-board/message-studio/message-quality";
import { resolveCampaignSnapshot } from "@/lib/recruiting-board/message-studio/campaign";

interface RouteContext {
  params: Promise<{ sessionId: string; messageId: string }>;
}

const patchSchema = z.object({
  versionToken: z.string().min(1),
  subject: z.string().max(500),
  body: z.string().max(8000),
  greeting: z.string().max(500).optional(),
  closing: z.string().max(1000).optional(),
  composerSections: z.record(z.string(), z.string()).optional(),
  checklist: z.record(z.string(), z.boolean()).optional(),
  status: z.string().optional(),
  explicitSave: z.boolean().optional(),
});

export async function GET(request: Request, context: RouteContext) {
  const { sessionId, messageId } = await context.params;

  let access;
  try {
    access = await requireApiOwnedSession(sessionId, "read", request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  try {
    const sessionStore = getRecruitingSessionStore();
    const session = await sessionStore.getSession(sessionId);
    if (!session?.package) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const messageStore = getRecruitingMessageStore();
    const message = await messageStore.getById(sessionId, messageId);
    if (!message) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }

    const target = session.package.best25Targets.find((t) => t.id === message.targetId);
    const versions = await messageStore.listVersions(messageId);
    const athleteContext = await loadAthleteMessageContext(
      session.intake,
      access.athleteId,
    );
    const targetContext = target
      ? buildTargetMessageContext(target)
      : null;
    const path = target ? resolveActionablePath(target) : null;
    const safety = validateMessageForCopy({
      subject: message.subject,
      greeting: message.greeting,
      body: message.body,
      closing: message.closing,
      schoolName: message.organizationName,
      athleteName: athleteContext.displayName,
      position: athleteContext.position,
      graduationYear: athleteContext.graduationYear,
      filmUrl: athleteContext.filmUrl,
      profileUrl: athleteContext.profileUrl,
      approvedPassportShareUrl: athleteContext.approvedPassportShareUrl,
      approvedFactStrings: approvedFactStringsFromAthlete(athleteContext),
    });

    const doNotUse =
      session.targetStatuses?.[message.targetId]?.status === "do_not_use";
    const fitBrief = targetContext
      ? buildRecruitFitBrief({ athlete: athleteContext, target: targetContext })
      : null;
    const claimLedger = targetContext
      ? buildClaimLedger({
          subject: message.subject,
          body: message.body,
          greeting: message.greeting,
          closing: message.closing,
          athlete: athleteContext,
          target: targetContext,
          fit: fitBrief,
        })
      : null;
    const qualityRubric =
      targetContext && fitBrief
        ? scoreMessageQuality({
            subject: message.subject,
            body: message.body,
            athlete: athleteContext,
            target: targetContext,
            fit: fitBrief,
            ledger: claimLedger,
          })
        : null;
    const recruiterQuickView =
      targetContext && fitBrief
        ? buildRecruiterQuickView({
            subject: message.subject,
            body: message.body,
            athlete: athleteContext,
            target: targetContext,
            fit: fitBrief,
          })
        : null;
    const campaign = resolveCampaignSnapshot({
      message,
      hasOfficialQuestionnaire: Boolean(targetContext?.officialQuestionnaire),
      doNotUse,
      parentReviewIncomplete:
        message.parentReviewRequired &&
        message.parentReviewStatus !== "approved" &&
        message.parentReviewStatus !== "not_required",
    });

    return NextResponse.json({
      message,
      versions,
      athleteContext,
      targetContext,
      missingFacts: missingAthleteFacts(athleteContext),
      actionablePath: path,
      safety,
      fitBrief,
      claimLedger,
      qualityRubric,
      recruiterQuickView,
      campaign,
      aiAvailable: isLiveAiConfigured(),
      doNotUse,
      outreachUnlocked: true,
    });
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Could not load message.") },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertRecruitingBoardAthleteMutationsAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  const { sessionId, messageId } = await context.params;

  let access;
  try {
    access = await requireStudioAuthor(sessionId, request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  let body: z.infer<typeof patchSchema>;
  try {
    body = patchSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid save payload." }, { status: 400 });
  }

  if (body.status && !isMessageStatus(body.status)) {
    return NextResponse.json({ error: "Unknown status." }, { status: 400 });
  }

  // Practice drafts cannot become ready_to_copy
  try {
    const messageStore = getRecruitingMessageStore();
    const existing = await messageStore.getById(sessionId, messageId);
    if (!existing) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }
    if (
      body.status === "ready_to_copy" &&
      (existing.isPracticeDraft || existing.destinationType === "practice_only")
    ) {
      return NextResponse.json(
        {
          error:
            "Practice drafts cannot be marked ready to copy until a verified path exists.",
        },
        { status: 400 },
      );
    }
    if (body.status === "ready_to_copy") {
      const checklist = body.checklist
        ? { ...createEmptyReviewChecklist(), ...body.checklist }
        : existing.checklist;
      if (!isReviewChecklistComplete(checklist as typeof existing.checklist)) {
        return NextResponse.json(
          { error: "Complete the review checklist before marking ready to copy." },
          { status: 400 },
        );
      }
      const sessionStore = getRecruitingSessionStore();
      const session = await sessionStore.getSession(sessionId);
      const athleteContext = await loadAthleteMessageContext(
        session?.intake,
        access.athleteId,
      );
      const safety = validateMessageForCopy({
        subject: body.subject,
        greeting: body.greeting ?? existing.greeting,
        body: body.body,
        closing: body.closing ?? existing.closing,
        schoolName: existing.organizationName,
        athleteName: athleteContext.displayName,
        position: athleteContext.position,
        graduationYear: athleteContext.graduationYear,
        filmUrl: athleteContext.filmUrl,
        profileUrl: athleteContext.profileUrl,
        approvedPassportShareUrl: athleteContext.approvedPassportShareUrl,
        approvedFactStrings: approvedFactStringsFromAthlete(athleteContext),
      });
      const blocked = copiedOutcomeBlockedReason({
        isPracticeDraft: existing.isPracticeDraft,
        parentReviewRequired: existing.parentReviewRequired,
        parentReviewStatus: existing.parentReviewStatus,
        safety,
      });
      if (blocked) {
        return NextResponse.json({ error: blocked }, { status: 400 });
      }
    }

    const saved = await messageStore.autosave({
      messageId,
      sessionId,
      versionToken: body.versionToken,
      subject: body.subject,
      body: body.body,
      greeting: body.greeting ?? existing.greeting,
      closing: body.closing ?? existing.closing,
      composerSections: body.composerSections,
      checklist: body.checklist
        ? ({ ...createEmptyReviewChecklist(), ...body.checklist } as typeof existing.checklist)
        : undefined,
      status: body.status && MESSAGE_STATUSES.includes(body.status as never)
        ? (body.status as typeof existing.status)
        : undefined,
      editedByUserId: access.userId,
      changeSource: "athlete_edit",
    });

    return NextResponse.json({ message: saved, saveState: "saved" });
  } catch (error) {
    if (error instanceof MessageConcurrencyError) {
      return NextResponse.json(
        { error: error.message, code: "VERSION_CONFLICT" },
        { status: 409 },
      );
    }
    if (error instanceof MessageNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof MessageValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: redactErrorForClient(error, "Could not save message.") },
      { status: 500 },
    );
  }
}
